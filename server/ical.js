// Calendar links (iCal) with Airbnb and Booking.com: we read theirs, they read ours.
import { randomBytes } from "node:crypto";
import { all, get, insert, now, run, transaction } from "./db.js";
import { fail, freeUnits, takenByNight } from "./bookings.js";
import { logError } from "./log.js";
import { readOutside } from "./outside.js";
import { domain, words } from "./property.js";
import { addDays, dateHere, eachNight, isDate, todayHere } from "../shared/stay.js";

const written = (s) => s.replace(/[\\;,]/g, "\\$&").replace(/\s+/g, " ");
const compact = (d) => d.replaceAll("-", "");
const calendar = (events) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Surf house booking//EN", "CALSCALE:GREGORIAN", ...events.flatMap((e) => [
    "BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${now().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${compact(e.start)}`, `DTEND;VALUE=DATE:${compact(e.end)}`,
    `SUMMARY:${e.summary}`, ...(e.location ? [`LOCATION:${e.location}`] : []), "END:VEVENT"]), "END:VCALENDAR", ""].join("\r\n");

export const newToken = () => randomBytes(16).toString("hex");
export const stayCalendar = (b) => calendar([{ uid: `${b.ref}@${domain}`, start: b.arrival, end: b.departure, summary: written(`${words(b.lang).houseFull} (${b.ref})`), location: written(words(b.lang).addressLine) }]);

/** Nights when the room is full, for one channel. That channel's own bookings are left out so they never echo back. */
export function exportFeed(token) {
  const feed = get("SELECT * FROM feeds WHERE token=?", token);
  if (!feed) return null;
  const room = get("SELECT * FROM rooms WHERE id=?", feed.room_id);
  const from = todayHere();
  const to = addDays(from, 540);
  const taken = takenByNight(room.id, from, to, { exceptFeed: feed.id, echoes: false });
  const events = [];
  for (const d of eachNight(from, to)) {
    if (room.active && room.units > (taken[d] || 0)) continue;
    const last = events.at(-1);
    if (last?.end === d) last.end = addDays(d, 1);
    else events.push({ start: d, end: addDays(d, 1), uid: `full-${room.id}-${d}@${domain}`, summary: "Not available" });
  }
  return calendar(events);
}

/** The day a calendar value falls on at the house: "20270104", or "20270104T233000Z" in universal time. A time without Z is already local. */
function dayOf(value) {
  const [, y, m, d, h, min, utc] = value?.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z?))?/) || [];
  return utc ? dateHere(new Date(Date.UTC(y, m - 1, d, h, min))) : y && `${y}-${m}-${d}`;
}
export function parseCalendar(source) {
  if (!/BEGIN:VCALENDAR/i.test(source)) throw Object.assign(new Error("The link did not return a calendar"), { code: "not_calendar" });
  const lines = source.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events = [];
  let e = null;
  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) e = {};
    else if (/^END:VEVENT/i.test(line)) {
      if (isDate(e.start) && e.status !== "CANCELLED") {
        // Leaving out the repetitions would sell nights that are taken. Refusing keeps the last known dates and tells the team.
        if (e.repeats === "forever" || e.repeats >= todayHere()) fail("calendar_repeats");
        if (!isDate(e.end) || e.end <= e.start) e.end = addDays(e.start, 1);
        events.push({ uid: e.uid || `${e.start}-${e.end}`, start: e.start, end: e.end });
      }
      e = null;
    } else if (e) {
      const [, key, value] = line.match(/^([A-Z-]+)[^:]*:(.*)$/i) || [];
      if (/^DTSTART$/i.test(key)) e.start = dayOf(value);
      if (/^DTEND$/i.test(key)) e.end = dayOf(value);
      if (/^RRULE$/i.test(key)) e.repeats = dayOf(value.match(/UNTIL=(\w+)/i)?.[1]) || "forever";
      if (/^UID$/i.test(key)) e.uid = value.trim().slice(0, 300);
      if (/^STATUS$/i.test(key)) e.status = value.trim().toUpperCase();
    }
  }
  return events;
}

const DAY_OLD = 864e5;
/**
 * Replaces a feed's blocks with what the channel says now. An event that first appears on nights already full
 * is usually our own booking coming back, but it can be a double booking: it is flagged as an echo.
 * An echo still closes its nights here, so cancelling our booking never sells them again by mistake. It is not passed on
 * to the other channels, or two calendars would keep repeating each other. If nothing else explains it for a whole day,
 * it is a real outside stay and becomes a normal one.
 */
export function applyFeed(feed, events) {
  const room = get("SELECT * FROM rooms WHERE id=?", feed.room_id);
  const today = todayHere();
  transaction(() => {
    const known = new Map(all("SELECT * FROM blocks WHERE feed_id=?", feed.id).map((b) => [`${b.uid}|${b.start}|${b.end}`, b]));
    for (const e of events.filter((x) => x.end > today)) {
      const key = `${e.uid}|${e.start}|${e.end}`;
      const before = known.get(key);
      known.delete(key);
      if (before) { reviewEcho(room, before, today); continue; }
      const start = e.start < today ? today : e.start;
      const echo = Number(eachNight(start, e.end).every((d) => freeUnits(room, d, addDays(d, 1)) === 0));
      insert("blocks", { room_id: room.id, start: e.start, end: e.end, units: feed.units, reason: feed.channel, feed_id: feed.id, uid: e.uid, echo });
    }
    for (const old of known.values()) run("DELETE FROM blocks WHERE id=?", old.id);
    run("UPDATE feeds SET last_sync=?, last_error=NULL WHERE id=?", now(), feed.id);
  });
}

function reviewEcho(room, block, today) {
  if (!block.echo) return;
  const start = block.start < today ? today : block.start;
  const taken = takenByNight(room.id, start, block.end, { exceptBlock: block.id });
  const explained = eachNight(start, block.end).every((d) => (taken[d] || 0) >= room.units);
  if (explained) run("UPDATE blocks SET uncovered_since=NULL WHERE id=?", block.id);
  else if (!block.uncovered_since) run("UPDATE blocks SET uncovered_since=? WHERE id=?", now(), block.id);
  else if (Date.now() - Date.parse(block.uncovered_since) > DAY_OLD) run("UPDATE blocks SET echo=0, uncovered_since=NULL WHERE id=?", block.id);
}

let running = null;
/** Two readings at once would only repeat each other: the second one waits for the first. */
export const syncFeeds = () => (running ||= readAll().finally(() => { running = null; }));
export const feedsResting = () => running;
async function readAll() {
  for (const feed of all("SELECT * FROM feeds WHERE url<>''")) {
    run("UPDATE feeds SET last_try=? WHERE id=?", now(), feed.id);
    try {
      applyFeed(feed, parseCalendar(await readOutside(feed.url)));
    } catch (error) {
      // keep the last good copy: old blocks are safer than an empty calendar
      if (!error.code) logError("Calendar", error);
      run("UPDATE feeds SET last_error=? WHERE id=?", error.code || "server", feed.id);
    }
  }
}

const LATE = 36e5; // four readings missed
/** Calendars nobody should count on now: never read, or not for an hour. Their last known dates stay closed. */
export const lateFeeds = (roomId = 0) => all(`SELECT f.id, f.channel, f.last_sync, f.last_error, r.name room FROM feeds f JOIN rooms r ON r.id=f.room_id
  WHERE f.url<>'' AND (?=0 OR f.room_id=?) AND ((f.last_sync IS NULL AND f.last_error IS NOT NULL) OR f.last_sync<?) ORDER BY f.id`, roomId, roomId, new Date(Date.now() - LATE).toISOString());
