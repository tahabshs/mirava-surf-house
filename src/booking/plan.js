// The guest's choices, and what the calendar needs to know about them. No interface code here.
import { MAX_NIGHTS, eachNight, addDays, nightsBetween, todayHere, unitsNeeded } from "../../shared/stay.js";
import { site } from "../lib/site.js";

const KEY = "house-booking";
export const EMPTY = { arrival: "", departure: "", guests: 2, profile: "international", roomId: 0, days: {}, promo: "", name: "", email: "", phone: "", notes: "" };

export function loadPlan() {
  let plan = EMPTY;
  try { plan = { ...EMPTY, ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* nothing saved */ }
  if (plan.arrival && plan.arrival < todayHere()) plan = { ...plan, arrival: "", departure: "", days: {} };
  const wanted = Number(new URLSearchParams(window.location.search).get("room"));
  if (site.rooms.some((r) => r.id === wanted)) plan = { ...plan, roomId: wanted };
  if (!site.rooms.some((r) => r.id === plan.roomId)) plan = { ...plan, roomId: 0 };
  return plan;
}
export const savePlan = (plan) => { try { sessionStorage.setItem(KEY, JSON.stringify(plan)); } catch { /* ignore */ } };
export const forgetPlan = () => { attempt = null; try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(ATTEMPT); } catch { /* ignore */ } };

const ATTEMPT = "house-booking-attempt";
let attempt = null;
/** One name per request, so that the same request sent again after a lost connection is not counted twice. */
export function attemptFor(request) {
  const body = JSON.stringify(request);
  try { attempt ??= JSON.parse(sessionStorage.getItem(ATTEMPT)); } catch { /* nothing saved */ }
  if (attempt?.body !== body) attempt = { body, id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("") };
  try { sessionStorage.setItem(ATTEMPT, JSON.stringify(attempt)); } catch { /* ignore */ }
  return attempt.id;
}

export const minNights = (plan) => (plan.profile === "moroccan" ? site.rules.minNightsMoroccan : site.rules.minNights);
export const nightsOf = (plan) => (plan.arrival && plan.departure ? nightsBetween(plan.arrival, plan.departure) : 0);
export const daysOf = (plan) => [...eachNight(plan.arrival, plan.departure), plan.departure];

/** { "2027-01-04": { 3: 2 } } (two people, activity 3) becomes the list the server expects. */
export function toExtras(plan) {
  const groups = new Map();
  const range = plan.departure ? new Set(daysOf(plan)) : new Set();
  for (const [day, chosen] of Object.entries(plan.days))
    if (range.has(day))
      for (const [id, qty] of Object.entries(chosen)) {
        const key = `${id}|${qty}`;
        if (!groups.has(key)) groups.set(key, { id: Number(id), qty, days: [] });
        groups.get(key).days.push(day);
      }
  return [...groups.values()];
}
export const toRequest = (plan) => ({ arrival: plan.arrival, departure: plan.departure, guests: plan.guests, profile: plan.profile, roomId: plan.roomId, extras: toExtras(plan), promo: plan.promo });

/** Answers the calendar's questions from the server's table of free beds. */
export function reader(table, plan) {
  const rooms = (table?.rooms || []).map((r) => ({ ...r, need: unitsNeeded(site.rooms.find((x) => x.id === r.id) || { kind: "shared" }, plan.guests) }));
  const has = (r, night) => (r.nights[night]?.[0] ?? 0) >= r.need;
  const roomsFor = (a, b) => rooms.filter((r) => eachNight(a, b).every((d) => has(r, d))).map((r) => r.id);
  const min = minNights(plan);
  return {
    roomsFor,
    canArrive: (d) => roomsFor(d, addDays(d, min)).length > 0,
    canLeave: (a, d) => nightsBetween(a, d) <= MAX_NIGHTS && roomsFor(a, d).length > 0,
    /** Lowest price for this party for one night. */
    priceFrom: (d) => rooms.filter((r) => has(r, d)).reduce((low, r) => Math.min(low, r.nights[d][1] * r.need), Infinity),
    left: (id, a, b) => { const r = rooms.find((x) => x.id === id); return r ? Math.min(...eachNight(a, b).map((d) => r.nights[d]?.[0] ?? 0)) : 0; },
    stayPrice: (id, a, b) => { const r = rooms.find((x) => x.id === id); return r ? eachNight(a, b).reduce((n, d) => n + (r.nights[d]?.[1] ?? 0) * r.need, 0) : 0; },
    need: (id) => rooms.find((x) => x.id === id)?.need ?? 0,
  };
}

/** The plan for another number of guests or another profile. Dates stay when they are still possible. */
export function withParty(table, plan, change) {
  const next = { ...plan, ...change };
  next.days = Object.fromEntries(Object.entries(plan.days).map(([day, chosen]) => [day, Object.fromEntries(Object.entries(chosen).map(([id, qty]) => [id, Math.min(qty, next.guests)]))]));
  if (!next.arrival) return next;
  const read = reader(table, next);
  const possible = next.departure ? nightsOf(next) >= minNights(next) && read.canLeave(next.arrival, next.departure) : read.canArrive(next.arrival);
  return possible ? next : { ...next, arrival: "", departure: "" };
}

/** Height of the water in a day, in %. Follows the forecast, then a calm imaginary swell. */
export const waterLevel = (day, waves) => {
  const h = waves?.[day];
  if (h !== undefined) return Math.min(78, 14 + h * 20);
  return 36 + 7 * Math.sin((Date.parse(day) / 864e5) * 1.1);
};
/** One day's slice of a continuous wave, in a 100 x 100 box. */
export function wavePath(day, waves) {
  const [a, b, c] = [addDays(day, -1), day, addDays(day, 1)].map((d) => 100 - waterLevel(d, waves));
  const [l, r] = [(a + b) / 2, (b + c) / 2].map((n) => n.toFixed(1));
  return `M0 ${l}C22 ${l} 28 ${b.toFixed(1)} 50 ${b.toFixed(1)}S78 ${r} 100 ${r}V100H0z`;
}
