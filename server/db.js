import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "./env.js";
import { seed } from "./seed.js";

mkdirSync(path.join(env.dataDir, "uploads"), { recursive: true });
export const db = new DatabaseSync(path.join(env.dataDir, "mirava.db"));
db.exec(`
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 4000;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, units INTEGER NOT NULL, capacity INTEGER NOT NULL, price INTEGER NOT NULL,
  bath TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, photos TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, example INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS seasons (id INTEGER PRIMARY KEY, name TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, percent INTEGER NOT NULL DEFAULT 0, prices TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY, category TEXT NOT NULL, price INTEGER NOT NULL, unit TEXT NOT NULL, moment TEXT NOT NULL,
  name TEXT NOT NULL, text TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, example INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS promos (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, percent INTEGER NOT NULL, start TEXT, end TEXT, max_uses INTEGER, min_nights INTEGER, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, date TEXT NOT NULL, time TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, token TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL,
  test INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'site', lang TEXT NOT NULL, profile TEXT NOT NULL,
  arrival TEXT NOT NULL, departure TEXT NOT NULL, guests INTEGER NOT NULL, room_id INTEGER NOT NULL REFERENCES rooms(id), units INTEGER NOT NULL,
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL,
  promo TEXT, total INTEGER NOT NULL, due_now INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0,
  hold_until TEXT, cancelled_at TEXT, refund_due INTEGER NOT NULL DEFAULT 0, staff_note TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS bookings_dates ON bookings(room_id, arrival, departure);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id), oid TEXT UNIQUE, created TEXT NOT NULL,
  amount INTEGER NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS feeds (id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id), channel TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', units INTEGER NOT NULL DEFAULT 1, token TEXT NOT NULL, last_sync TEXT, last_error TEXT);
CREATE TABLE IF NOT EXISTS blocks (
  id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id), start TEXT NOT NULL, end TEXT NOT NULL, units INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '', feed_id INTEGER REFERENCES feeds(id) ON DELETE CASCADE, uid TEXT, echo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS checkins (id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id), created TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, created TEXT NOT NULL, subject TEXT NOT NULL, email TEXT NOT NULL, fields TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, created TEXT NOT NULL, recipient TEXT NOT NULL, reply_to TEXT, subject TEXT NOT NULL, html TEXT NOT NULL, sent TEXT, tries INTEGER NOT NULL DEFAULT 0, error TEXT);
CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, page TEXT NOT NULL, lang TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, page, lang));
`);

const statements = new Map();
const prepare = (sql) => {
  if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
  return statements.get(sql);
};
const JSON_COLUMNS = new Set(["name", "text", "title", "photos", "prices", "lines", "data", "fields"]);
/** Rows come back as plain objects, with JSON columns already parsed. Guest names are plain text. */
const parse = (row) => {
  if (!row) return row;
  const out = { ...row };
  for (const k of Object.keys(out))
    if (JSON_COLUMNS.has(k) && typeof out[k] === "string" && /^[[{]/.test(out[k])) {
      try { out[k] = JSON.parse(out[k]); } catch { /* plain text that starts with a bracket */ }
    }
  return out;
};
export const all = (sql, ...a) => prepare(sql).all(...a).map(parse);
export const get = (sql, ...a) => parse(prepare(sql).get(...a));
export const run = (sql, ...a) => prepare(sql).run(...a);

const toColumn = (v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v !== null && typeof v === "object" ? JSON.stringify(v) : v);
/** Column names always come from our own code, never from a request. */
export function insert(table, row) {
  const keys = Object.keys(row);
  return Number(run(`INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`, ...keys.map((k) => toColumn(row[k]))).lastInsertRowid);
}
export function update(table, id, row) {
  const keys = Object.keys(row);
  return run(`UPDATE ${table} SET ${keys.map((k) => k + "=?").join(",")} WHERE id=?`, ...keys.map((k) => toColumn(row[k])), id).changes;
}

let depth = 0;
/** All or nothing. Nested calls join the outer transaction. */
export function transaction(work) {
  if (depth) return work();
  db.exec("BEGIN IMMEDIATE");
  depth = 1;
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    depth = 0;
  }
}

export const now = () => new Date().toISOString();

export const DEFAULT_SETTINGS = {
  mode: "test", // "test": example data, nothing is charged. "live": real bookings.
  minNights: 4,
  minNightsMoroccan: 2,
  depositPercent: 30,
  euroRate: 10.8, // dirhams for one euro, indicative
  policy: [{ days: 14, refund: 100 }, { days: 7, refund: 50 }, { days: 0, refund: 0 }],
  requestHours: 48, // how long a request holds the bed while the house answers
  idRetentionDays: 365,
  email: "",
  whatsapp: "",
  instagram: "",
  phone: "",
  checkIn: "",
  checkOut: "",
  restaurantHours: "",
  buffetHours: "",
  company: { name: "", form: "", address: "", rc: "", ice: "", licence: "", director: "", host: "", cndp: "" },
};
export function settings() {
  const stored = Object.fromEntries(prepare("SELECT key, value FROM settings").all().map((r) => [r.key, JSON.parse(r.value)]));
  return { ...DEFAULT_SETTINGS, ...stored, company: { ...DEFAULT_SETTINGS.company, ...stored.company } };
}
export const saveSetting = (key, value) =>
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));

if (!get("SELECT id FROM rooms LIMIT 1") && !get("SELECT key FROM settings WHERE key = 'seeded'")) {
  transaction(() => {
    seed(insert);
    saveSetting("seeded", now());
  });
}
