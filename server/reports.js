// Figures for the house. The value of bookings and the money received are different things and never added together.
//   value     total price of the stays that arrive in the period and are confirmed, in the house or finished
//   received  payments written down with a date in the period, corrections included
//   nights    beds or rooms sold for each night of the period
import { fail, SOLD } from "./bookings.js";
import { all, settings } from "./db.js";
import { addDays, eachNight, isDate, nightsBetween, todayInMorocco } from "../shared/stay.js";

const monthOf = (d) => d.slice(0, 7);
export const monthStart = (d = todayInMorocco()) => monthOf(d) + "-01";
export const monthEnd = (d = todayInMorocco()) => addDays(monthStart(addDays(monthStart(d), 32)), -1);
const MAX_DAYS = 1100;

/** `from` and `to` are both included. */
export function report(from = monthStart(), to = monthEnd()) {
  if (!isDate(from) || !isDate(to) || to < from) fail("dates");
  if (nightsBetween(from, to) > MAX_DAYS) fail("period");
  const test = settings().mode === "live" ? 0 : 1;
  const end = addDays(to, 1);
  const rooms = all("SELECT id, name, units, active FROM rooms ORDER BY sort, id");
  const capacity = rooms.reduce((n, r) => n + (r.active ? r.units : 0), 0); // as the house is set up today
  const blank = () => ({ stays: 0, guests: 0, value: 0, owed: 0, nights: 0, outside: 0, received: 0, refunded: 0 });
  const total = blank();
  const months = {};
  for (const d of eachNight(from, end)) (months[monthOf(d)] ||= { month: monthOf(d), capacity: 0, ...blank() }).capacity += capacity;
  const byRoom = Object.fromEntries(rooms.map((r) => [r.id, { id: r.id, name: r.name, capacity: r.active ? r.units * nightsBetween(from, end) : 0, ...blank() }]));
  const add = (day, roomId, row) => { for (const box of [total, months[monthOf(day)], byRoom[roomId]].filter(Boolean)) for (const [k, n] of Object.entries(row)) box[k] += n; };

  for (const b of all(`SELECT room_id, arrival, guests, total, balance FROM stays WHERE test=? AND status IN ${SOLD} AND arrival>=? AND arrival<?`, test, from, end)) add(b.arrival, b.room_id, { stays: 1, guests: b.guests, value: b.total, owed: b.balance });
  const each = (rows, key) => rows.forEach((x) => eachNight(x.start < from ? from : x.start, x.end > end ? end : x.end).forEach((d) => add(d, x.room_id, { [key]: x.units })));
  each(all("SELECT o.room_id, o.start, o.end, o.units FROM occupied o JOIN bookings b ON b.id=o.id WHERE o.source='booking' AND b.status<>'REQUESTED' AND o.test=? AND o.start<? AND o.end>?", test, end, from), "nights");
  each(all("SELECT room_id, start, end, units FROM blocks WHERE feed_id IS NOT NULL AND echo=0 AND start<? AND end>?", end, from), "outside");
  const byMethod = {};
  for (const p of all("SELECT p.paid_on, p.kind, p.amount, p.method, b.room_id FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE b.test=? AND p.paid_on>=? AND p.paid_on<?", test, from, end)) {
    add(p.paid_on, p.room_id, p.kind === "refund" ? { refunded: -p.amount } : { received: p.amount });
    byMethod[p.method] = (byMethod[p.method] || 0) + p.amount;
  }
  return { from, to, capacity: capacity * nightsBetween(from, end), ...total, months: Object.values(months), rooms: Object.values(byRoom).filter((r) => r.capacity || r.nights || r.stays || r.received || r.refunded), methods: Object.entries(byMethod).map(([method, amount]) => ({ method, amount })).sort((a, b) => b.amount - a.amount) };
}
