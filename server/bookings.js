// Availability, prices and the life of a booking. The page only suggests; everything is decided here.
import { randomBytes, randomInt } from "node:crypto";
import { all, get, insert, now, run, settings, transaction } from "./db.js";
import { logEvent } from "./history.js";
import { linkGuest } from "./guests.js";
import { disguise, seal } from "./vault.js";
import { mailBooking, mailReady } from "./mail.js";
import { offered } from "./property.js";
import { addDays, eachNight, isDate, MAX_GUESTS, MAX_NIGHTS, nightPrice, nightsBetween, refundPercent, todayHere, unitsNeeded } from "../shared/stay.js";

/** An error the page can explain to the guest. */
export class ApiError extends Error {
  constructor(code, status = 400, extra = {}) {
    super(code);
    Object.assign(this, { code, status, extra });
  }
}
export const fail = (code, status, extra) => { throw new ApiError(code, status, extra); };

/** Stays that count in the figures, for a WHERE. */
export const SOLD = "('CONFIRMED','CHECKED_IN','CHECKED_OUT')";
const inFuture = (ms) => new Date(Date.now() + ms).toISOString();
const isTest = () => (settings().mode === "live" ? 0 : 1);

/* ---------- availability ---------- */

/**
 * Units taken per night: { "2027-01-04": 3 }. What counts is defined once, in the "occupied" view.
 * `echoes` are outside stays that look like our own booking coming back (see applyFeed).
 */
export function takenByNight(roomId, from, to, { exceptBlock = 0, exceptFeed = 0, echoes = true, test = isTest() } = {}) {
  const taken = {};
  all(`SELECT start, end, units FROM occupied WHERE room_id=? AND start<? AND end>? AND (test IS NULL OR test=?)
       AND NOT (source='block' AND id=?) AND COALESCE(feed_id,0)<>? AND echo<=?`, roomId, to, from, test, exceptBlock, exceptFeed || -1, Number(echoes))
    .forEach((x) => { for (const d of eachNight(x.start < from ? from : x.start, x.end > to ? to : x.end)) taken[d] = (taken[d] || 0) + x.units; });
  return taken;
}
export function freeUnits(room, from, to, options) {
  const taken = takenByNight(room.id, from, to, options);
  return Math.max(0, Math.min(...eachNight(from, to).map((d) => room.units - (taken[d] || 0))));
}
export const isHolding = (b) => Boolean(get("SELECT id FROM occupied WHERE source='booking' AND id=?", b.id));

/** Is there room for `units`? A booking being changed keeps the places it already holds and only needs the difference. */
export function hasPlace(room, from, to, units, current = null) {
  const taken = takenByNight(room.id, from, to, { test: current ? current.test : isTest() });
  const own = current && current.room_id === room.id && isHolding(current) ? current : null;
  return eachNight(from, to).every((d) => {
    const extra = units - (own && d >= own.arrival && d < (own.left_on || own.departure) ? own.units : 0);
    return extra <= 0 || room.units - (taken[d] || 0) >= extra;
  });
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

const promoUses = (code) => get("SELECT COUNT(*) n FROM bookings WHERE promo=? AND test=? AND id IN (SELECT id FROM occupied WHERE source='booking')", code, isTest()).n;
function findPromo(code, nights) {
  const wanted = String(code || "").trim().toUpperCase();
  if (!wanted) return null;
  const p = get("SELECT * FROM promos WHERE code=? AND active=1", wanted);
  const today = todayHere();
  const usable = p && (!p.start || p.start <= today) && (!p.end || today <= p.end) && (!p.min_nights || nights >= p.min_nights) && (!p.max_uses || promoUses(p.code) < p.max_uses);
  return usable ? p : { invalid: true };
}

/** A code already granted stays granted, unless the stay became too short for it. */
function agreedPromo(current, nights) {
  const line = current.lines.find((l) => l.type === "promo");
  if (!line) return null;
  const rule = get("SELECT min_nights FROM promos WHERE code=?", line.code);
  return rule?.min_nights > nights ? null : { code: line.code, percent: line.percent };
}

/**
 * Checks a request against every rule and prices it. Amounts are whole dirhams, tax included.
 * `current` is the booking being changed: activities and codes it already has keep the price agreed at the time.
 */
export function quote(input, { staff = false, current = null } = {}) {
  const s = settings();
  const { arrival, departure } = input;
  const guests = Number(input.guests);
  const profile = input.profile === "moroccan" ? "moroccan" : "international";
  if (!isDate(arrival) || !isDate(departure) || departure <= arrival) fail("dates");
  if (!staff && arrival < todayHere()) fail("past");
  const nights = nightsBetween(arrival, departure);
  const min = profile === "moroccan" ? s.minNightsMoroccan : s.minNights;
  if (!staff && nights < min) fail("min_stay", 400, { min });
  if (nights > MAX_NIGHTS) fail("too_long", 400, { max: MAX_NIGHTS });
  if (!Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS) fail("guests");

  const room = get("SELECT * FROM rooms WHERE id=? AND (active=1 OR id=?)", Number(input.roomId) || 0, current?.room_id ?? 0);
  if (!room) fail("room");
  const units = unitsNeeded(room, guests);
  if (!hasPlace(room, arrival, departure, units, current)) fail("unavailable", 409);

  const seasons = all("SELECT * FROM seasons ORDER BY start");
  const stay = eachNight(arrival, departure).reduce((sum, d) => sum + nightPrice(room, d, seasons) * units, 0);
  const lines = [{ type: "stay", id: room.id, name: room.name, units, nights, amount: stay }];

  const lastDay = departure;
  for (const x of Array.isArray(input.extras) ? input.extras.slice(0, 40) : []) {
    const had = current?.lines.find((l) => l.type === "extra" && l.id === Number(x?.id));
    const a = had ? { ...had, price: had.amount / (had.qty * had.days.length) } : get("SELECT * FROM activities WHERE id=? AND active=1", Number(x?.id) || 0);
    const days = [...new Set(Array.isArray(x?.days) ? x.days : [])].filter((d) => isDate(d) && d >= arrival && d <= lastDay).sort();
    const qty = Number(x?.qty);
    if (!a || !days.length || !Number.isInteger(qty) || qty < 1 || qty > MAX_GUESTS) fail("extras");
    lines.push({ type: "extra", id: a.id, name: a.name, moment: a.moment, unit: a.unit, days, qty, amount: a.price * qty * days.length });
  }

  const promo = current ? agreedPromo(current, nights) : findPromo(input.promo, nights);
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  if (promo && !promo.invalid) lines.push({ type: "promo", code: promo.code, percent: promo.percent, amount: -Math.round((subtotal * promo.percent) / 100) });
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  const deposit = Math.min(total, Math.ceil((total * s.depositPercent) / 100));
  return {
    arrival, departure, guests, profile, nights, roomId: room.id, units, lines, total, deposit,
    promo: promo && !promo.invalid ? promo.code : null, promoError: Boolean(promo?.invalid),
  };
}

/* ---------- life of a booking ---------- */

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no characters that look alike
function newRef() {
  for (;;) {
    const ref = settings().bookingLetters + "-" + Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    if (!get("SELECT id FROM bookings WHERE ref=?", ref)) return ref;
  }
}
export const text = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max);
/** A leading bracket would be read back as JSON. */
const personName = (v) => text(v, 120).replace(/^[[{\s]+/, "");
export const validEmail = (v) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(v) && v.length < 200;

/** What one visitor may ask for before the house has answered: enough for a large family or a group, not enough to empty the calendar. */
const MAX_OPEN = 3;
const MAX_HELD = 180; // beds or rooms, times nights
function checkOpenRequests(guest, q, from) {
  const digits = (p) => p.replace(/\D/g, "").slice(-9);
  const mine = all("SELECT email, phone, asked_from, units, arrival, departure FROM bookings WHERE status='REQUESTED' AND hold_until>? AND test=?", now(), isTest())
    .filter((b) => b.email.toLowerCase() === guest.email.toLowerCase() || digits(b.phone) === digits(guest.phone) || (from && b.asked_from === from));
  const held = mine.reduce((n, b) => n + b.units * nightsBetween(b.arrival, b.departure), q.units * q.nights);
  if (mine.length >= MAX_OPEN || held > MAX_HELD) fail("open_requests", 429);
}

export function createBooking(input, { address = "" } = {}) {
  const from = address ? disguise(address) : null;
  const guest = { name: personName(input.name), email: text(input.email, 200), phone: text(input.phone, 40), notes: text(input.notes, 1500) };
  if (guest.name.length < 2) fail("name");
  if (!validEmail(guest.email)) fail("email");
  if (guest.phone.replace(/\D/g, "").length < 6) fail("phone");
  if (input.terms !== true) fail("terms");
  const attempt = /^[\w-]{20,64}$/.test(input.attempt) ? input.attempt : null;
  return transaction(() => {
    // The answer to a request can get lost on the way. Sent again, it finds the booking it already made.
    const made = attempt && get("SELECT id FROM bookings WHERE attempt=?", attempt);
    if (made) return byId(made.id);
    const q = quote(input);
    if (q.promoError) fail("promo");
    checkOpenRequests(guest, q, from);
    if (Number.isInteger(input.expected) && input.expected !== q.total) fail("price_changed", 409, { total: q.total });
    const id = insert("bookings", {
      ...guest, ref: newRef(), token: randomBytes(18).toString("base64url"), created: now(), status: "REQUESTED", test: isTest(),
      lang: offered(input.lang), profile: q.profile, arrival: q.arrival, departure: q.departure,
      guests: q.guests, room_id: q.roomId, units: q.units, lines: q.lines, promo: q.promo, total: q.total, deposit: q.deposit,
      hold_until: inFuture(settings().requestHours * 36e5), asked_from: from, attempt,
    });
    logEvent(id, "created", "Guest", { total: q.total });
    linkGuest(byId(id));
    const booking = byId(id);
    mailBooking("requested", booking);
    mailBooking("house_request", booking);
    return booking;
  });
}

/** Booking taken by the team: phone, WhatsApp or walk-in. */
export function createManual(input, author) {
  return transaction(() => {
    const q = quote(input, { staff: true });
    const name = personName(input.name);
    const email = text(input.email, 200);
    if (name.length < 2) fail("name");
    if (email && !validEmail(email)) fail("email");
    const id = insert("bookings", {
      ref: newRef(), token: randomBytes(18).toString("base64url"), created: now(), status: "CONFIRMED", test: isTest(), source: "manual",
      lang: offered(input.lang || "fr"), profile: q.profile, arrival: q.arrival, departure: q.departure, guests: q.guests, room_id: q.roomId,
      units: q.units, name, email, phone: text(input.phone, 40), notes: text(input.notes, 1500), lines: q.lines, promo: q.promo, total: q.total, deposit: q.deposit,
    });
    logEvent(id, "created", author, { total: q.total });
    linkGuest(byId(id));
    const b = byId(id);
    if (b.email && b.arrival >= todayHere()) mailBooking("confirmed", b);
    return b;
  });
}

/** "stays" is the bookings table plus what the payment lines add up to: paid, balance, refund_due, payment_status. */
export const byId = (id) => get("SELECT * FROM stays WHERE id=?", id);
export const byKey = (ref, token) => get("SELECT * FROM stays WHERE ref=? AND token=?", String(ref || ""), String(token || "")) || fail("not_found", 404);

/** What a guest would get back by cancelling today. */
export function refundFor(b) {
  const percent = refundPercent(settings().policy, nightsBetween(todayHere(), b.arrival));
  return { percent, amount: Math.round((Math.max(0, b.paid) * percent) / 100) };
}

/** The part of the deposit the house is still waiting for. Asked only once the stay is confirmed. */
export const depositStillDue = (b) => (b.status === "CONFIRMED" ? Math.max(0, b.deposit - b.paid) : 0);

/** Everything the guest's own page may show. Reasons written by the team stay inside. */
export function guestView(b) {
  const live = b.status !== "REQUESTED" || b.hold_until > now();
  const depositDue = depositStillDue(b);
  return {
    ref: b.ref, status: live ? b.status : "EXPIRED", test: Boolean(b.test), arrival: b.arrival, departure: b.departure,
    nights: nightsBetween(b.arrival, b.departure), guests: b.guests, units: b.units, roomId: b.room_id, name: b.name, email: b.email, lines: b.lines,
    total: b.total, paid: b.paid, balance: b.balance, refundDue: b.refund_due, holdUntil: b.hold_until, depositDue, depositInfo: depositDue ? settings().paymentInfo[b.lang] || "" : "",
    refund: refundFor(b), canCancel: ["REQUESTED", "CONFIRMED"].includes(b.status) && live && b.arrival > todayHere(),
    emailed: Boolean(b.email) && mailReady(),
    onlineCheckin: settings().onlineCheckin, checkedIn: Boolean(get("SELECT id FROM checkins WHERE booking_id=?", b.id)),
  };
}

const CHECKIN_FIELDS = ["name", "birth", "nationality", "documentType", "documentNumber", "residence", "from", "to", "entry"];
export function saveCheckin(b, guests) {
  if (!settings().onlineCheckin) fail("closed", 409);
  if (!["CONFIRMED", "CHECKED_IN"].includes(b.status)) fail("not_active", 409);
  if (!Array.isArray(guests) || !guests.length || guests.length > b.guests) fail("checkin");
  const data = guests.map((g) => Object.fromEntries(CHECKIN_FIELDS.map((k) => [k, text(g?.[k], 120)])));
  if (data.some((g) => !g.name || !isDate(g.birth) || !g.nationality || !g.documentNumber)) fail("checkin");
  run("INSERT INTO checkins (booking_id, created, data) VALUES (?,?,?) ON CONFLICT(booking_id) DO UPDATE SET data=excluded.data, created=excluded.created", b.id, now(), seal(data, b.id));
}
/** Identity details are deleted once they are no longer needed. */
export const purgeCheckins = () =>
  run("DELETE FROM checkins WHERE booking_id IN (SELECT id FROM bookings WHERE departure<?)", addDays(todayHere(), -settings().idRetentionDays));
