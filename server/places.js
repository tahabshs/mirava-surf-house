// The numbered beds and rooms behind each room type: who sleeps where, and what has to be cleaned.
import { fail, text } from "./bookings.js";
import { all, get, insert, now, run, settings, transaction, update } from "./db.js";
import { todayInMorocco } from "../shared/stay.js";

const isTest = () => (settings().mode === "live" ? 0 : 1);

/** Who is in each place now: { placeId: booking }. */
export function guestsInPlaces(test = isTest()) {
  const here = {};
  for (const b of all("SELECT id, ref, name, departure, places FROM bookings WHERE status='CHECKED_IN' AND test=?", test)) for (const id of b.places) here[id] = b;
  return here;
}

/** One place for each bed or room sold. Follows the number set in the room, and never drops a place someone sleeps in. */
export function placesOf(roomId) {
  const { units } = get("SELECT units FROM rooms WHERE id=?", roomId) || fail("room");
  const list = () => all("SELECT * FROM places WHERE room_id=? ORDER BY sort, id", roomId);
  const places = list();
  if (places.length === units) return places;
  return transaction(() => {
    const last = places.at(-1)?.sort ?? 0;
    for (let i = 1; i <= units - places.length; i++) insert("places", { room_id: roomId, label: String(last + i), sort: last + i });
    const used = { ...guestsInPlaces(0), ...guestsInPlaces(1) };
    places.filter((p) => !used[p.id]).slice(units).forEach((p) => run("DELETE FROM places WHERE id=?", p.id));
    return list();
  });
}

/** Checks a choice of places for a booking. An empty choice is allowed: numbering beds is a help, not a duty. */
export function choosePlaces(b, wanted) {
  const ids = [...new Set((Array.isArray(wanted) ? wanted : []).map(Number))];
  if (!ids.length) return [];
  const known = new Set(placesOf(b.room_id).map((p) => p.id));
  const here = guestsInPlaces(b.test);
  if (ids.length > b.units || ids.some((id) => !known.has(id) || (here[id] && here[id].id !== b.id))) fail("places", 409);
  return ids;
}
export const labelsOf = (ids) => ids.map((id) => get("SELECT label FROM places WHERE id=?", id)?.label).filter(Boolean).join(", ");
export const toClean = (ids, author) => ids.forEach((id) => update("places", id, { state: "TO_CLEAN", changed: now(), author }));

export function changePlace(id, input, author) {
  const place = get("SELECT * FROM places WHERE id=?", Number(id) || 0) || fail("not_found", 404);
  const row = {};
  if (input.state !== undefined) row.state = ["READY", "TO_CLEAN"].includes(input.state) ? input.state : fail("invalid", 400, { field: "state" });
  if (input.note !== undefined) row.note = text(input.note, 300);
  if (input.label !== undefined) row.label = text(input.label, 20) || fail("invalid", 400, { field: "label" });
  if (row.label && get("SELECT id FROM places WHERE room_id=? AND label=? AND id<>?", place.room_id, row.label, place.id)) fail("name_used", 409, { field: "label" });
  if (Object.keys(row).length) update("places", place.id, { ...row, changed: now(), author });
}

/** Everything housekeeping needs on one screen. */
export function board() {
  const today = todayInMorocco();
  const here = guestsInPlaces();
  const arriving = Object.fromEntries(all("SELECT room_id, SUM(units) n FROM bookings WHERE status='CONFIRMED' AND test=? AND arrival<=? AND departure>? GROUP BY room_id", isTest(), today, today).map((x) => [x.room_id, x.n]));
  const closed = Object.fromEntries(all("SELECT room_id, SUM(units) n FROM blocks WHERE feed_id IS NULL AND start<=? AND end>? GROUP BY room_id", today, today).map((x) => [x.room_id, x.n]));
  return all("SELECT id, name, kind, units, active FROM rooms ORDER BY sort, id").map((r) => ({
    ...r, arriving: arriving[r.id] || 0, closed: closed[r.id] || 0,
    places: placesOf(r.id).map((p) => ({ ...p, guest: here[p.id] ? { id: here[p.id].id, name: here[p.id].name, departure: here[p.id].departure } : null })),
  })).filter((r) => r.active || r.arriving || r.places.some((p) => p.guest));
}
