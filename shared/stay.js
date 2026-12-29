// Date and stay rules shared by the server (which decides) and the page (which guides).
// Dates are plain "YYYY-MM-DD" strings; a night belongs to the day it starts.
const DAY = 864e5;
const utc = (d) => Date.parse(d + "T00:00:00Z");

export const isDate = (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(utc(d)) && new Date(utc(d)).toISOString().startsWith(d);
export const addDays = (d, n) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
export const nightsBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
/** Every night from a up to, but not including, b. */
export const eachNight = (a, b) => Array.from({ length: Math.max(0, nightsBetween(a, b)) }, (_, i) => addDays(a, i));

let zone = "Africa/Casablanca";
/** Set once from the property settings. A day starts and ends where the house is, not where the visitor or the server is. */
export const setTimeZone = (z) => { zone = z; };
const calendars = {}; // one per time zone, kept because browsers take a while to prepare them
export const dateHere = (when) => (calendars[zone] ||= new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })).format(when);
export const todayHere = () => dateHere(new Date());
export const hourHere = () => Number(new Date().toLocaleString("en-GB", { timeZone: zone, hour: "2-digit" }));

/** Beds in a shared room, or whole rooms for a private one. */
export const unitsNeeded = (room, guests) => (room.kind === "shared" ? guests : Math.ceil(guests / room.capacity));

/** Price of one unit for one night. A season's own price for the room wins over its percentage. */
export function nightPrice(room, date, seasons) {
  const season = seasons.find((s) => s.start <= date && date <= s.end);
  if (!season) return room.price;
  const own = season.prices?.[room.id];
  return Number(own) > 0 ? Number(own) : Math.round(room.price * (1 + season.percent / 100));
}

/** Share of the paid amount returned when cancelling `days` before arrival. `policy` is [{ days, refund }]. */
export const refundPercent = (policy, days) =>
  [...policy].sort((a, b) => b.days - a.days).find((p) => days >= p.days)?.refund ?? 0;

export const MAX_NIGHTS = 60;
export const MAX_GUESTS = 12;
export const MOMENTS = ["morning", "afternoon", "evening"];
export const CATEGORIES = ["surf", "experiences", "food", "beauty"];
