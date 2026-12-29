import { mkdirSync } from "node:fs";
import { PROPERTY } from "../shared/property.js";
import { setTimeZone } from "../shared/stay.js";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "./env.js";
import { migrate } from "./migrations.js";
import { seed } from "./seed.js";
import { seal } from "./vault.js";

mkdirSync(path.join(env.dataDir, "uploads"), { recursive: true, mode: 0o700 }); // only the site's own user may look inside
export const db = new DatabaseSync(path.join(env.dataDir, "mirava.db"));
db.exec("PRAGMA busy_timeout = 4000");
db.exec("PRAGMA secure_delete = ON"); // what is deleted is really overwritten in the file
migrate(db, { backupDir: path.join(env.dataDir, "backups"), seal });

// For searches: "Élodie" is found by "elodie", and a phone number however it was typed.
db.function("fold", { deterministic: true }, (v) => String(v ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
db.function("digits", { deterministic: true }, (v) => String(v ?? "").replace(/\D/g, "").slice(-9));

const statements = new Map();
const prepare = (sql) => {
  if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
  return statements.get(sql);
};
const JSON_COLUMNS = new Set(["name", "text", "title", "photos", "prices", "lines", "data", "fields", "facilities", "places", "room"]);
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
  ...PROPERTY,
  mode: "test", // "test": example data. "live": real bookings.
  minNights: 4,
  minNightsMoroccan: 2,
  depositPercent: 30, // what the house may ask for once a request is confirmed
  paymentMethods: [], // extra ways to be paid, next to cash and bank transfer
  paymentInfo: { en: "", fr: "", ar: "" }, // how to send the deposit, shown to confirmed guests only
  euroRate: 10.8, // what one euro is worth, for the indicative amounts. 0: no amounts in euros
  policy: [{ days: 14, refund: 100 }, { days: 7, refund: 50 }, { days: 0, refund: 0 }],
  requestHours: 48, // how long a request holds the bed while the house answers
  onlineCheckin: false, // guests may send identity details from home. The house opens it once the CNDP has authorised it
  idRetentionDays: 365,
  reminderDays: 3, // days before arrival when guests are reminded. 0: no reminder
  guestYears: 0, // years after which contact details are erased. 0: kept until someone erases them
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
export function saveSetting(key, value) {
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
  if (key === "timeZone") setTimeZone(value);
}
setTimeZone(settings().timeZone);

if (!get("SELECT id FROM rooms LIMIT 1") && !get("SELECT key FROM settings WHERE key = 'seeded'")) {
  transaction(() => {
    seed(insert);
    saveSetting("seeded", now());
  });
}
