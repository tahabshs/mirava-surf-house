// Availability, prices and the life of a booking. The page only suggests; everything is decided here.
import { randomBytes, randomInt } from "node:crypto";
import { all, get, insert, now, run, settings, transaction, update } from "./db.js";
import { env } from "./env.js";
import { mailBooking, mailStatus } from "./mail.js";
import { addDays, eachNight, isDate, MAX_GUESTS, MAX_NIGHTS, nightPrice, nightsBetween, refundPercent, todayInMorocco, unitsNeeded } from "../shared/stay.js";

/** An error the page can explain to the guest. */
export class ApiError extends Error {
  constructor(code, status = 400, extra = {}) {
    super(code);
    Object.assign(this, { code, status, extra });
  }
}
export const fail = (code, status, extra) => { throw new ApiError(code, status, extra); };

const PAYMENT_MINUTES = 30;
const inFuture = (ms) => new Date(Date.now() + ms).toISOString();
const isTest = () => (settings().mode === "live" ? 0 : 1);
export const paymentMethod = () => (env.cmi ? "cmi" : isTest() ? "demo" : "request");

/* ---------- availability ---------- */

/** Units taken per night: { "2027-01-04": 3 }. Holds count until they run out. */
export function takenByNight(roomId, from, to, { exceptBooking = 0, exceptFeed = 0 } = {}) {
  const taken = {};
  const add = (a, b, n) => { for (const d of eachNight(a < from ? from : a, b > to ? to : b)) taken[d] = (taken[d] || 0) + n; };
  all(`SELECT arrival, departure, units FROM bookings WHERE room_id=? AND arrival<? AND departure>? AND test=? AND id<>?
       AND (status='confirmed' OR (status IN ('pending','requested') AND hold_until>?))`, roomId, to, from, isTest(), exceptBooking, now())
    .forEach((b) => add(b.arrival, b.departure, b.units));
  all("SELECT start, end, units FROM blocks WHERE room_id=? AND start<? AND end>? AND echo=0 AND COALESCE(feed_id,0)<>?", roomId, to, from, exceptFeed || -1)
    .forEach((b) => add(b.start, b.end, b.units));
  return taken;
}
export function freeUnits(room, from, to, options) {
  const taken = takenByNight(room.id, from, to, options);
  return Math.max(0, Math.min(...eachNight(from, to).map((d) => room.units - (taken[d] || 0))));
}

/** Per room and night: units left and price. */
export function availability(from, to) {
  const seasons = all("SELECT * FROM seasons ORDER BY start");
  return all("SELECT * FROM rooms WHERE active=1 ORDER BY sort, id").map((room) => {
    const taken = takenByNight(room.id, from, to);
    return { id: room.id, nights: Object.fromEntries(eachNight(from, to).map((d) => [d, [Math.max(0, room.units - (taken[d] || 0)), nightPrice(room, d, seasons)]])) };
  });
}

/* ---------- price ---------- */

const promoUses = (code) => get("SELECT COUNT(*) n FROM bookings WHERE promo=? AND test=? AND (status='confirmed' OR (status IN ('pending','requested') AND hold_until>?))", code, isTest(), now()).n;
function findPromo(code, nights) {
  const wanted = String(code || "").trim().toUpperCase();
  if (!wanted) return null;
  const p = get("SELECT * FROM promos WHERE code=? AND active=1", wanted);
  const today = todayInMorocco();
  const usable = p && (!p.start || p.start <= today) && (!p.end || today <= p.end) && (!p.min_nights || nights >= p.min_nights) && (!p.max_uses || promoUses(p.code) < p.max_uses);
  return usable ? p : { invalid: true };
}

/** Checks a request against every rule and prices it. Amounts are whole dirhams, tax included. */
export function quote(input, { exceptBooking, staff = false } = {}) {
  const s = settings();
  const { arrival, departure } = input;
  const guests = Number(input.guests);
  const profile = input.profile === "moroccan" ? "moroccan" : "international";
  if (!isDate(arrival) || !isDate(departure) || departure <= arrival) fail("dates");
  if (!staff && arrival < todayInMorocco()) fail("past");
  const nights = nightsBetween(arrival, departure);
  const min = profile === "moroccan" ? s.minNightsMoroccan : s.minNights;
  if (!staff && nights < min) fail("min_stay", 400, { min });
  if (nights > MAX_NIGHTS) fail("too_long", 400, { max: MAX_NIGHTS });
  if (!Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS) fail("guests");

  const room = get("SELECT * FROM rooms WHERE id=? AND active=1", Number(input.roomId) || 0);
  if (!room) fail("room");
  const units = unitsNeeded(room, guests);
  if (freeUnits(room, arrival, departure, { exceptBooking }) < units) fail("unavailable", 409);

  const seasons = all("SELECT * FROM seasons ORDER BY start");
  const stay = eachNight(arrival, departure).reduce((sum, d) => sum + nightPrice(room, d, seasons) * units, 0);
  const lines = [{ type: "stay", id: room.id, name: room.name, units, nights, amount: stay }];

  const lastDay = departure;
  for (const x of Array.isArray(input.extras) ? input.extras.slice(0, 40) : []) {
    const a = get("SELECT * FROM activities WHERE id=? AND active=1", Number(x?.id) || 0);
    const days = [...new Set(Array.isArray(x?.days) ? x.days : [])].filter((d) => isDate(d) && d >= arrival && d <= lastDay).sort();
    const qty = Number(x?.qty);
    if (!a || !days.length || !Number.isInteger(qty) || qty < 1 || qty > MAX_GUESTS) fail("extras");
    lines.push({ type: "extra", id: a.id, name: a.name, moment: a.moment, unit: a.unit, days, qty, amount: a.price * qty * days.length });
  }

  const promo = findPromo(input.promo, nights);
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  if (promo && !promo.invalid) lines.push({ type: "promo", code: promo.code, percent: promo.percent, amount: -Math.round((subtotal * promo.percent) / 100) });
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  const deposit = Math.min(total, Math.ceil((total * s.depositPercent) / 100));
  return {
    arrival, departure, guests, profile, nights, roomId: room.id, units, lines, total, deposit,
    promo: promo && !promo.invalid ? promo.code : null, promoError: Boolean(promo?.invalid),
    dueNow: input.plan === "full" ? total : deposit,
  };
}

/* ---------- life of a booking ---------- */

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no characters that look alike
function newRef() {
  for (;;) {
    const ref = "MIR-" + Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    if (!get("SELECT id FROM bookings WHERE ref=?", ref)) return ref;
  }
}
const text = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max);
/** A leading bracket would be read back as JSON. */
const personName = (v) => text(v, 120).replace(/^[[{\s]+/, "");
export const validEmail = (v) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(v) && v.length < 200;

export function createBooking(input) {
  const guest = { name: personName(input.name), email: text(input.email, 200), phone: text(input.phone, 40), notes: text(input.notes, 1500) };
  if (guest.name.length < 2) fail("name");
  if (!validEmail(guest.email)) fail("email");
  if (guest.phone.replace(/\D/g, "").length < 6) fail("phone");
  if (input.terms !== true) fail("terms");
  const method = paymentMethod();
  return transaction(() => {
    const q = quote(input);
    if (q.promoError) fail("promo");
    if (Number.isInteger(input.expected) && input.expected !== q.total) fail("price_changed", 409, { total: q.total });
    const request = method === "request";
    const id = insert("bookings", {
      ...guest, ref: newRef(), token: randomBytes(18).toString("base64url"), created: now(), status: request ? "requested" : "pending", test: isTest(),
      lang: ["en", "fr", "ar"].includes(input.lang) ? input.lang : "en", profile: q.profile, arrival: q.arrival, departure: q.departure,
      guests: q.guests, room_id: q.roomId, units: q.units, lines: q.lines, promo: q.promo, total: q.total, due_now: q.dueNow,
      hold_until: inFuture(request ? settings().requestHours * 36e5 : PAYMENT_MINUTES * 6e4),
    });
    const booking = byId(id);
    if (request) { mailBooking("requested", booking); mailBooking("house_request", booking); }
    return booking;
  });
}

/** Booking taken by the team: phone, WhatsApp or walk-in. */
export function createManual(input) {
  return transaction(() => {
    const q = quote(input, { staff: true });
    const name = personName(input.name);
    if (name.length < 2) fail("name");
    const id = insert("bookings", {
      ref: newRef(), token: randomBytes(18).toString("base64url"), created: now(), status: "confirmed", test: isTest(), source: "manual",
      lang: ["en", "fr", "ar"].includes(input.lang) ? input.lang : "fr", profile: q.profile, arrival: q.arrival, departure: q.departure, guests: q.guests, room_id: q.roomId,
      units: q.units, name, email: text(input.email, 200), phone: text(input.phone, 40), notes: text(input.notes, 1500), lines: q.lines, promo: q.promo, total: q.total, due_now: 0,
    });
    return byId(id);
  });
}

export const byId = (id) => get("SELECT * FROM bookings WHERE id=?", id);
export const byKey = (ref, token) => get("SELECT * FROM bookings WHERE ref=? AND token=?", String(ref || ""), String(token || "")) || fail("not_found", 404);

export function confirmBooking(b) {
  update("bookings", b.id, { status: "confirmed", hold_until: null });
  const fresh = byId(b.id);
  if (fresh.email) mailBooking("confirmed", fresh);
  mailBooking("house_confirmed", fresh);
  return fresh;
}

export function recordPayment(b, { amount, method, oid = null, detail = "" }) {
  insert("payments", { booking_id: b.id, oid, created: now(), amount, method, status: "paid", detail });
  refreshPaid(b.id);
}
export const refreshPaid = (id) =>
  run("UPDATE bookings SET paid=(SELECT COALESCE(SUM(amount),0) FROM payments WHERE booking_id=? AND status='paid') WHERE id=?", id, id);

/** What a guest would get back by cancelling today. */
export function refundFor(b) {
  const percent = refundPercent(settings().policy, nightsBetween(todayInMorocco(), b.arrival));
  return { percent, amount: Math.round((Math.max(0, b.paid) * percent) / 100) };
}

export function cancelBooking(b, { by, refund }) {
  if (!["pending", "requested", "confirmed"].includes(b.status)) fail("not_active", 409);
  if (by === "guest" && b.arrival <= todayInMorocco()) fail("too_late", 409);
  const due = refund ?? refundFor(b).amount;
  return transaction(() => {
    update("bookings", b.id, { status: "cancelled", cancelled_at: now(), refund_due: due, hold_until: null });
    const fresh = byId(b.id);
    if (fresh.email) mailBooking("cancelled", fresh);
    if (by === "guest") mailBooking("house_cancelled", fresh);
    return fresh;
  });
}

/** Unpaid holds and unanswered requests give their beds back. */
export function expireHolds() {
  all("SELECT * FROM bookings WHERE status IN ('pending','requested') AND hold_until<=?", now()).forEach((b) => {
    update("bookings", b.id, { status: "expired" });
    if (b.status === "requested") mailBooking("expired", b);
  });
}

/** Everything the guest's own page may show. */
export function guestView(b) {
  const live = b.hold_until === null || b.hold_until > now();
  return {
    ref: b.ref, status: ["pending", "requested"].includes(b.status) && !live ? "expired" : b.status, test: Boolean(b.test), arrival: b.arrival, departure: b.departure,
    nights: nightsBetween(b.arrival, b.departure), guests: b.guests, units: b.units, roomId: b.room_id, name: b.name, email: b.email, lines: b.lines,
    total: b.total, dueNow: b.due_now, paid: b.paid, refundDue: b.refund_due, holdUntil: b.hold_until, payment: paymentMethod(),
    refund: refundFor(b), canCancel: ["pending", "requested", "confirmed"].includes(b.status) && live && b.arrival > todayInMorocco(),
    emailed: Boolean(b.email) && mailStatus().configured,
    checkedIn: Boolean(get("SELECT id FROM checkins WHERE booking_id=?", b.id)),
  };
}

const CHECKIN_FIELDS = ["name", "birth", "nationality", "documentType", "documentNumber", "residence", "from", "to", "entry"];
export function saveCheckin(b, guests) {
  if (b.status !== "confirmed") fail("not_active", 409);
  if (!Array.isArray(guests) || !guests.length || guests.length > b.guests) fail("checkin");
  const data = guests.map((g) => Object.fromEntries(CHECKIN_FIELDS.map((k) => [k, text(g?.[k], 120)])));
  if (data.some((g) => !g.name || !isDate(g.birth) || !g.nationality || !g.documentNumber)) fail("checkin");
  run("INSERT INTO checkins (booking_id, created, data) VALUES (?,?,?) ON CONFLICT(booking_id) DO UPDATE SET data=excluded.data, created=excluded.created", b.id, now(), JSON.stringify(data));
}
/** Identity details are deleted once they are no longer needed. */
export const purgeCheckins = () =>
  run("DELETE FROM checkins WHERE booking_id IN (SELECT id FROM bookings WHERE departure<?)", addDays(todayInMorocco(), -settings().idRetentionDays));
