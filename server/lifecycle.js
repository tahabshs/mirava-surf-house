// The life of a booking after it is created: every status change and every modification goes through here.
import { all, get, now, transaction, update } from "./db.js";
import { byId, fail, hasPlace, isHolding, quote, refundFor, takenByNight, text, validEmail } from "./bookings.js";
import { relinkGuest } from "./guests.js";
import { logEvent } from "./history.js";
import { choosePlaces, guestsInPlaces, labelsOf, toClean } from "./places.js";
import { mailBooking } from "./mail.js";
import { eachNight, todayInMorocco } from "../shared/stay.js";

/** The only moves that exist. Anything else is refused. */
export const NEXT = {
  REQUESTED: ["CONFIRMED", "REJECTED", "CANCELLED", "EXPIRED"],
  EXPIRED: ["CONFIRMED"], // the house answers late, and the place is still free
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["CHECKED_OUT", "CONFIRMED"],
  CHECKED_OUT: ["CHECKED_IN"],
  NO_SHOW: ["CONFIRMED"],
  REJECTED: [],
  CANCELLED: [],
};
/** Taking back a click made by mistake. */
const UNDO = { CHECKED_IN: "CONFIRMED", CHECKED_OUT: "CHECKED_IN", NO_SHOW: "CONFIRMED" };

/** The database has the last word on capacity: its refusal becomes a normal "no longer free" answer. */
function safely(work) {
  try { return transaction(work); } catch (error) {
    if (/already full on these nights/.test(error.message)) fail("unavailable", 409);
    throw error;
  }
}
/** Reads the booking inside the transaction, so a decision is never based on an old screen. */
function move(id, to, author, { action, guard, set = () => ({}), data = () => ({}), mail = [] }) {
  return safely(() => {
    const b = byId(id) || fail("not_found", 404);
    if (!NEXT[b.status].includes(to)) fail("not_active", 409);
    guard?.(b);
    update("bookings", id, { status: to, asked_from: null, ...set(b) });
    logEvent(id, action, author, { from: b.status, ...data(b) });
    const fresh = byId(id);
    mail.forEach((kind) => { if (kind.startsWith("house_") || fresh.email) mailBooking(kind, fresh); });
    return fresh;
  });
}
/**
 * Channel events on the nights of an unanswered request, in a room that was already full. Our own calendar coming back looks
 * exactly like a real sale made there meanwhile, so nobody here can tell: the house has to look before it confirms.
 */
export const doubtsAbout = (b) => (["REQUESTED", "EXPIRED"].includes(b.status)
  ? all("SELECT id, reason AS channel, start, end FROM blocks WHERE echo=1 AND room_id=? AND start<? AND end>? ORDER BY start", b.room_id, b.departure, b.arrival) : []);

const reasonFrom = (v, required) => { const s = text(v, 500); return required && s.length < 3 ? fail("reason") : s; };

/** `checked` says that the house looked at the channels named by doubtsAbout. */
export const confirmBooking = (b, author, { checked = false } = {}) => move(b.id, "CONFIRMED", author, {
  action: "confirmed", mail: ["confirmed"],
  guard: (x) => {
    if (!["REQUESTED", "EXPIRED"].includes(x.status)) fail("not_active", 409);
    if (x.departure <= todayInMorocco()) fail("past");
    const room = get("SELECT * FROM rooms WHERE id=?", x.room_id);
    // Held places are kept for this guest, unless Airbnb or Booking.com sold them meanwhile. Lapsed ones must still be free.
    const taken = takenByNight(room.id, x.arrival, x.departure, { echoes: false, test: x.test });
    const free = isHolding(x) ? eachNight(x.arrival, x.departure).every((d) => taken[d] <= room.units) : hasPlace(room, x.arrival, x.departure, x.units, x);
    if (!free) fail("unavailable", 409);
    if (!checked && doubtsAbout(x).length) fail("check_channel", 409);
  },
  set: () => ({ hold_until: null, close_reason: "" }),
});

export const rejectBooking = (b, { reason }, author) => {
  const why = reasonFrom(reason, true);
  return move(b.id, "REJECTED", author, { action: "rejected", mail: ["rejected"], set: () => ({ hold_until: null, cancelled_at: now(), close_reason: why }), data: () => ({ reason: why }) });
};

/** `refund` is what the house decides to give back; without it, the cancellation rules decide. */
export function cancelBooking(b, { by, refund, reason }, author = "Guest") {
  const why = reasonFrom(reason, by === "house");
  let due = 0;
  return move(b.id, "CANCELLED", author, {
    action: "cancelled", mail: by === "guest" ? ["cancelled", "house_cancelled"] : ["cancelled"],
    guard: (x) => {
      if (by === "guest" && x.arrival <= todayInMorocco()) fail("too_late", 409);
      if (refund !== undefined && !(Number.isInteger(refund) && refund >= 0 && refund <= x.paid)) fail("amount");
      due = refund ?? refundFor(x).amount;
    },
    set: (x) => ({ hold_until: null, cancelled_at: now(), close_reason: why, refund_total: x.refunded + due }),
    data: () => ({ reason: why, refund: due }),
  });
}

/** `places`: the numbered beds or rooms given to the guests, if the house uses them. */
export const checkIn = (b, author, { places } = {}) => move(b.id, "CHECKED_IN", author, {
  action: "checked_in",
  guard: (x) => {
    if (x.status !== "CONFIRMED") fail("not_active", 409);
    if (todayInMorocco() < x.arrival) fail("too_early", 409);
    if (todayInMorocco() >= x.departure) fail("past");
  },
  set: (x) => ({ places: choosePlaces(x, places) }), data: (x) => { const given = labelsOf(choosePlaces(x, places)); return given ? { places: given } : {}; },
});
/** Moves guests who are in the house to other beds or rooms of the same kind. */
export const movePlaces = (b, { places }, author) => transaction(() => {
  const x = byId(b.id);
  if (x.status !== "CHECKED_IN") fail("not_active", 409);
  const next = choosePlaces(x, places);
  toClean(x.places.filter((id) => !next.includes(id)), author);
  update("bookings", x.id, { places: next });
  logEvent(x.id, "places", author, { places: labelsOf(next) });
  return byId(x.id);
});
/** A place left before the end is free again from that night. */
const freedToday = (x) => ({ left_on: todayInMorocco() < x.departure ? todayInMorocco() : null });
export const checkOut = (b, author) => move(b.id, "CHECKED_OUT", author, { action: "checked_out", set: (x) => { toClean(x.places, author); return freedToday(x); } });
export const markNoShow = (b, author) => move(b.id, "NO_SHOW", author, {
  action: "no_show", guard: (x) => { if (todayInMorocco() < x.arrival) fail("too_early", 409); }, set: freedToday,
});
export const undoStep = (b, author) => move(b.id, UNDO[b.status] || fail("not_active", 409), author, {
  action: "undone",
  // Back in the house: the same beds, unless someone else has them now. Back to expected: no beds yet.
  set: (x) => { const here = guestsInPlaces(x.test); return { left_on: null, places: UNDO[x.status] === "CHECKED_IN" && !x.places.some((id) => here[id]) ? x.places : [] }; },
});

/** Requests left unanswered give their places back. */
export const expireHolds = () => transaction(() =>
  all("SELECT id FROM bookings WHERE status='REQUESTED' AND hold_until<=?", now()).forEach((b) => move(b.id, "EXPIRED", "Mirava", { action: "expired", mail: ["expired"] })));

/** What the team can do with this booking today. The screen shows these and nothing else. */
export function actionsFor(b) {
  const today = todayInMorocco();
  const has = (to) => NEXT[b.status].includes(to);
  const here = b.status === "CONFIRMED" && today >= b.arrival;
  return [
    has("CONFIRMED") && !UNDO[b.status] && b.departure > today && "confirm",
    has("REJECTED") && "reject",
    here && today < b.departure && "checkin",
    has("CHECKED_OUT") && "checkout",
    canChange(b) && "change",
    here && "noshow",
    b.status === "CONFIRMED" && "cancel",
    UNDO[b.status] && "undo",
  ].filter(Boolean);
}

/* ---------- changing a stay ---------- */

const canChange = (b) => ["CONFIRMED", "CHECKED_IN"].includes(b.status) || (b.status === "REQUESTED" && isHolding(b));
const KEPT_PRICE = { en: "Agreed price", fr: "Prix convenu", ar: "السعر المتفق عليه" };

/** Works out a change without saving it. `price: "keep"` leaves the total as agreed and shows the difference on its own line. */
export function planChange(b, input) {
  const today = todayInMorocco();
  if (!canChange(b)) fail("not_active", 409);
  const wanted = { arrival: input.arrival ?? b.arrival, departure: input.departure ?? b.departure, guests: input.guests ?? b.guests, roomId: input.roomId ?? b.room_id, profile: input.profile ?? b.profile };
  if (wanted.arrival !== b.arrival && (b.status === "CHECKED_IN" || wanted.arrival < today)) fail("past");
  if (wanted.departure < today) fail("dates");
  const had = b.lines.filter((l) => l.type === "extra");
  const inside = (d) => d >= wanted.arrival && d <= wanted.departure;
  const extras = Array.isArray(input.extras) ? input.extras : had.map((l) => ({ id: l.id, qty: l.qty, days: l.days.filter(inside) })).filter((l) => l.days.length);
  const q = quote({ ...wanted, extras }, { staff: true, current: b });
  const keep = input.price === "keep" && q.total !== b.total;
  if (keep) q.lines.push({ type: "adjust", name: KEPT_PRICE, amount: b.total - q.total });
  const total = keep ? b.total : q.total;
  // Money received above the old total was accepted on purpose; only what this change frees is given back.
  const toReturn = Math.max(0, b.paid - total - Math.max(0, b.paid - b.total));
  return {
    row: { arrival: q.arrival, departure: q.departure, guests: q.guests, profile: q.profile, room_id: q.roomId, units: q.units, lines: q.lines, promo: q.promo, total, deposit: keep ? b.deposit : q.deposit, refund_total: toReturn ? b.refunded + toReturn : Math.min(b.refund_total, b.refunded) },
    nights: q.nights, priced: q.total, toReturn,
    dropped: Array.isArray(input.extras) ? [] : had.flatMap((l) => l.days.filter((d) => !inside(d)).map((day) => ({ name: l.name, day }))),
  };
}

const FACTS = ["arrival", "departure", "guests", "room_id", "units", "total"];
/** Saves a change, only at the price that was shown. */
export function changeStay(b, input, author) {
  return safely(() => {
    const before = byId(b.id);
    const { row, toReturn } = planChange(before, input);
    if (input.expected !== row.total) fail("price_changed", 409, { total: row.total });
    const facts = Object.fromEntries(FACTS.filter((k) => before[k] !== row[k]).map((k) => [k, [before[k], row[k]]]));
    const activities = JSON.stringify(before.lines.filter((l) => l.type === "extra")) !== JSON.stringify(row.lines.filter((l) => l.type === "extra"));
    if (!Object.keys(facts).length && !activities) return before;
    const keep = row.room_id === before.room_id ? before.places.slice(0, row.units) : [];
    if (before.status === "CHECKED_IN") toClean(before.places.filter((id) => !keep.includes(id)), author);
    update("bookings", b.id, { ...row, places: keep });
    logEvent(b.id, "changed", author, { ...facts, ...(activities && { activities }), ...(toReturn && { refund: toReturn }), reason: text(input.reason, 500) });
    const fresh = byId(b.id);
    if (fresh.email) mailBooking("changed", fresh);
    return fresh;
  });
}

/** Contact details. The history keeps which ones changed, not their content. */
export function changeContact(b, input, author) {
  const row = { name: text(input.name, 120).replace(/^[[{\s]+/, ""), email: text(input.email, 200), phone: text(input.phone, 40), notes: text(input.notes, 1500), lang: ["en", "fr", "ar"].includes(input.lang) ? input.lang : b.lang };
  if (row.name.length < 2) fail("name");
  if (row.email && !validEmail(row.email)) fail("email");
  return transaction(() => {
    const fields = Object.keys(row).filter((k) => row[k] !== b[k]);
    if (fields.length) { update("bookings", b.id, row); relinkGuest(byId(b.id)); logEvent(b.id, "contact", author, { fields }); }
    return byId(b.id);
  });
}
