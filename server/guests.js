// The people behind the bookings. Each booking keeps its own copy of the contact details given for it.
import { randomBytes } from "node:crypto";
import { fail, SOLD, text } from "./bookings.js";
import { all, get, insert, now, run, settings, transaction, update } from "./db.js";
import { logActivity } from "./history.js";
import { addDays, todayInMorocco } from "../shared/stay.js";

const isTest = () => (settings().mode === "live" ? 0 : 1);
export const PAGE = 25;
/** For a search with LIKE: accents and capitals do not matter, and % or _ are ordinary characters. */
export const searchFor = (q) => { const s = text(q, 60); return `%${s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\\%_]/g, "\\$&")}%`; };
/** Four digits or more also search phone numbers, however they were typed. */
export const phoneSearch = (q) => { const d = String(q ?? "").replace(/\D/g, "").replace(/^(00)?212|^0/, ""); return d.length >= 4 ? `%${d}%` : "-"; };

const firstName = (name) => text(name, 120).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[\s,]+/)[0];
/**
 * Same e-mail; or same phone and first name when one of the two has no e-mail. A family or a group may share a phone:
 * two records for one person do no harm, one record for two people would.
 */
function known({ name, email, phone }) {
  const byMail = email && get("SELECT * FROM guests WHERE email=? COLLATE NOCASE", email);
  if (byMail) return byMail;
  const digits = phone.replace(/\D/g, "").slice(-9);
  if (digits.length < 8) return null;
  return all("SELECT * FROM guests WHERE digits(phone)=? AND (email='' OR ?='') ORDER BY id", digits, email).find((g) => firstName(g.name) === firstName(name));
}
/** Called inside the transaction that saves the booking. A public request never changes details we already have. */
export function linkGuest(b) {
  const g = known(b);
  if (g) update("guests", g.id, { email: g.email || b.email, phone: g.phone || b.phone });
  const id = g?.id ?? insert("guests", { created: now(), name: b.name, email: b.email, phone: b.phone });
  update("bookings", b.id, { guest_id: id });
}
/** After the team corrected the details of a booking. */
export function relinkGuest(b) {
  const alone = b.guest_id && !get("SELECT id FROM bookings WHERE guest_id=? AND id<>?", b.guest_id, b.id);
  const other = known(b);
  if (alone && (!other || other.id === b.guest_id)) return update("guests", b.guest_id, { name: b.name, email: b.email, phone: b.phone });
  linkGuest(b);
  if (alone) run("DELETE FROM guests WHERE id=? AND note='' AND id NOT IN (SELECT guest_id FROM bookings WHERE guest_id IS NOT NULL)", b.guest_id);
  return undefined;
}

export function guestList({ q, page }) {
  const at = Math.max(1, Number.parseInt(page, 10) || 1);
  const where = "FROM guests g JOIN bookings b ON b.guest_id=g.id AND b.test=? WHERE (fold(g.name) LIKE ? ESCAPE '\\' OR fold(g.email) LIKE ? ESCAPE '\\' OR digits(g.phone) LIKE ?)";
  const args = [isTest(), searchFor(q), searchFor(q), phoneSearch(q)];
  const { total } = get(`SELECT COUNT(DISTINCT g.id) total ${where}`, ...args);
  return {
    total, page: at, pages: Math.max(1, Math.ceil(total / PAGE)),
    rows: all(`SELECT g.id, g.name, g.email, g.phone, g.note<>'' AS noted, COUNT(*) bookings, SUM(b.status IN ${SOLD}) stays, MAX(b.arrival) latest ${where} GROUP BY g.id ORDER BY latest DESC, g.id DESC LIMIT ? OFFSET ?`, ...args, PAGE, (at - 1) * PAGE),
  };
}
export function guestCard(id) {
  const g = get("SELECT * FROM guests WHERE id=?", Number(id) || 0) || fail("not_found", 404);
  const bookings = all("SELECT id, ref, arrival, departure, guests, units, room_id, status, total, paid, payment_status FROM stays WHERE guest_id=? AND test=? ORDER BY arrival DESC", g.id, isTest());
  return bookings.length ? { ...g, bookings } : fail("not_found", 404);
}
export const noteGuest = (id, note, author) => {
  const g = guestCard(id);
  update("guests", g.id, { note: text(note, 3000) });
  logActivity(author, "guest_note", { guest: g.id });
};

/**
 * Removes the person and keeps the stay: dates, room and amounts stay for the accounts.
 * The history of a booking cannot be rewritten; it never holds contact details, but a reason typed by the team stays.
 */
export function eraseGuest(id, author) {
  transaction(() => {
    const g = get("SELECT * FROM guests WHERE id=?", Number(id) || 0) || fail("not_found", 404);
    const bookings = all("SELECT * FROM stays WHERE guest_id=?", g.id);
    if (bookings.some((b) => ["REQUESTED", "CHECKED_IN"].includes(b.status) || (b.status === "CONFIRMED" && b.departure >= todayInMorocco()))) fail("guest_expected", 409);
    if (bookings.some((b) => b.refund_due > 0)) fail("refund_open", 409);
    const blank = { name: "Client effacé", email: "", phone: "" };
    for (const b of bookings) {
      update("bookings", b.id, { ...blank, notes: "", staff_note: "", close_reason: "", token: randomBytes(18).toString("base64url") });
      run("DELETE FROM checkins WHERE booking_id=?", b.id);
      run("DELETE FROM outbox WHERE booking_id=? OR instr(html, ?)>0 OR instr(subject, ?)>0", b.id, b.ref, b.ref);
    }
    for (const email of new Set([g.email, ...bookings.map((b) => b.email)].filter(Boolean))) {
      run("DELETE FROM messages WHERE email=? COLLATE NOCASE", email);
      run("DELETE FROM outbox WHERE recipient=? COLLATE NOCASE OR reply_to=? COLLATE NOCASE", email, email);
    }
    update("guests", g.id, { ...blank, note: "" });
    logActivity(author, "guest_erased", { bookings: bookings.map((b) => b.ref) });
  });
}
/** Only when the house has set a limit. Counts from the last day of the last stay. */
export function purgeGuests() {
  const years = settings().guestYears;
  if (!years) return;
  const limit = addDays(todayInMorocco(), -Math.round(years * 365.25));
  run("DELETE FROM messages WHERE created<?", limit);
  for (const g of all("SELECT g.id FROM guests g JOIN bookings b ON b.guest_id=g.id WHERE g.name<>'Client effacé' GROUP BY g.id HAVING MAX(b.departure)<?", limit)) {
    try { eraseGuest(g.id, "Mirava"); } catch (error) { if (!error.code) throw error; } // a refund still to make keeps the person
  }
}
