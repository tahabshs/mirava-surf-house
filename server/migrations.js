// The history of the database, one numbered step at a time. Steps that have shipped are never edited: add a new one.
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/** 1. The tables as they were before numbered steps existed. An older database already has them. */
const FIRST_TABLES = `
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
`;

/**
 * 2. Payment is no longer taken online. Money received is a ledger written by the team: lines are added, never changed.
 * What a booking has received, still owes or must give back is always calculated from those lines (view "stays").
 */
const MANUAL_PAYMENTS = `
CREATE TABLE bookings_new (
  id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, token TEXT NOT NULL, created TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('REQUESTED','CONFIRMED','REJECTED','CANCELLED','CHECKED_IN','CHECKED_OUT','NO_SHOW','EXPIRED')),
  test INTEGER NOT NULL CHECK (test IN (0,1)), source TEXT NOT NULL DEFAULT 'site', lang TEXT NOT NULL, profile TEXT NOT NULL,
  arrival TEXT NOT NULL, departure TEXT NOT NULL CHECK (departure > arrival), guests INTEGER NOT NULL CHECK (guests > 0),
  room_id INTEGER NOT NULL REFERENCES rooms(id), units INTEGER NOT NULL CHECK (units > 0),
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL,
  promo TEXT, total INTEGER NOT NULL CHECK (total >= 0), deposit INTEGER NOT NULL CHECK (deposit BETWEEN 0 AND total),
  hold_until TEXT, cancelled_at TEXT, refund_total INTEGER NOT NULL DEFAULT 0 CHECK (refund_total >= 0), staff_note TEXT NOT NULL DEFAULT '');
INSERT INTO bookings_new (id, ref, token, created, status, test, source, lang, profile, arrival, departure, guests, room_id, units,
    name, email, phone, notes, lines, promo, total, deposit, hold_until, cancelled_at, refund_total, staff_note)
  SELECT id, ref, token, created,
    CASE status WHEN 'requested' THEN 'REQUESTED' WHEN 'confirmed' THEN 'CONFIRMED' WHEN 'cancelled' THEN 'CANCELLED' WHEN 'expired' THEN 'EXPIRED' WHEN 'pending' THEN 'EXPIRED' ELSE status END,
    test, source, lang, profile, arrival, departure, guests, room_id, units, name, email, phone, notes, lines, promo, total,
    CASE WHEN due_now = 0 THEN 0 ELSE MIN(total, (total * COALESCE((SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'depositPercent'), 30) + 99) / 100) END,
    hold_until, cancelled_at,
    refund_due + COALESCE((SELECT -SUM(amount) FROM payments p WHERE p.booking_id = bookings.id AND p.status = 'paid' AND p.amount < 0), 0), staff_note
  FROM bookings;

CREATE TABLE payments_new (
  id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id), created TEXT NOT NULL, paid_on TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('deposit','payment','refund')), amount INTEGER NOT NULL CHECK (amount <> 0),
  method TEXT NOT NULL, reference TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', author TEXT NOT NULL,
  adjustment TEXT NOT NULL DEFAULT '', corrects INTEGER UNIQUE REFERENCES payments(id),
  CHECK ((amount > 0) = ((kind <> 'refund') = (corrects IS NULL))));
INSERT INTO payments_new (id, booking_id, created, paid_on, kind, amount, method, note, author)
  SELECT p.id, p.booking_id, p.created, substr(p.created, 1, 10),
    CASE WHEN p.amount < 0 THEN 'refund' WHEN p.method IN ('cmi','demo') AND p.amount < b.total THEN 'deposit' ELSE 'payment' END,
    p.amount, CASE p.method WHEN 'cmi' THEN 'card' WHEN 'demo' THEN 'other' WHEN 'refund' THEN 'other' ELSE p.method END, p.detail, 'Before accounts existed'
  FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE p.status = 'paid' AND p.amount <> 0;

DROP TABLE payments;
DROP TABLE bookings;
ALTER TABLE bookings_new RENAME TO bookings;
ALTER TABLE payments_new RENAME TO payments;
CREATE INDEX bookings_dates ON bookings(room_id, arrival, departure);
CREATE INDEX bookings_status ON bookings(status, arrival);
CREATE INDEX payments_booking ON payments(booking_id);

CREATE TRIGGER payments_never_change BEFORE UPDATE ON payments BEGIN SELECT RAISE(ABORT, 'A payment line is never changed: add a correction'); END;
CREATE TRIGGER payments_never_deleted BEFORE DELETE ON payments BEGIN SELECT RAISE(ABORT, 'A payment line is never deleted: add a correction'); END;
CREATE TRIGGER payments_correct_once BEFORE INSERT ON payments WHEN NEW.corrects IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.id = NEW.corrects AND p.booking_id = NEW.booking_id AND p.kind = NEW.kind AND p.amount = -NEW.amount AND p.corrects IS NULL)
  BEGIN SELECT RAISE(ABORT, 'A correction must cancel one whole line of the same booking'); END;
CREATE TRIGGER payments_not_above_total BEFORE INSERT ON payments WHEN NEW.amount > 0 AND NEW.adjustment = ''
  AND NEW.amount + (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE booking_id = NEW.booking_id) > (SELECT total FROM bookings WHERE id = NEW.booking_id)
  BEGIN SELECT RAISE(ABORT, 'Payments above the total need a written reason'); END;

CREATE VIEW stays AS
  SELECT s.*,
    CASE WHEN status IN ('REQUESTED','CONFIRMED','CHECKED_IN','CHECKED_OUT','NO_SHOW') THEN MAX(0, total - paid) ELSE 0 END AS balance,
    MAX(0, MIN(paid, refund_total - refunded)) AS refund_due,
    CASE
      WHEN refunded > 0 AND (paid <= 0 OR (status IN ('CANCELLED','REJECTED') AND refunded >= refund_total)) THEN 'REFUNDED'
      WHEN paid <= 0 AND total > 0 THEN 'UNPAID'
      WHEN paid >= total THEN 'FULLY_PAID'
      WHEN beyond_deposit = 0 AND refunded = 0 THEN 'DEPOSIT_RECEIVED'
      ELSE 'PARTIALLY_PAID'
    END AS payment_status
  FROM (
    SELECT b.*,
      (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.booking_id = b.id) AS paid,
      (SELECT COALESCE(-SUM(amount), 0) FROM payments p WHERE p.booking_id = b.id AND p.kind = 'refund') AS refunded,
      (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.booking_id = b.id AND p.kind = 'payment') AS beyond_deposit
    FROM bookings b) s;
`;

/**
 * 3. The database itself refuses to sell a night twice, and every booking keeps its history.
 * "occupied" is the one definition of what takes a place: stays, requests still on hold, closed dates and outside bookings.
 */
const CERTAIN = "('CONFIRMED','CHECKED_IN','CHECKED_OUT','NO_SHOW')";
const SQL_NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
/** Aborts when a night that the booking did not hold before is now above the room's capacity. */
const refuseOversold = (heldBefore) => `
  SELECT RAISE(ABORT, 'This room is already full on these nights') WHERE EXISTS (
    SELECT 1 FROM (
      SELECT NEW.arrival AS night
      UNION SELECT start FROM occupied WHERE room_id = NEW.room_id
      ${heldBefore ? "UNION SELECT COALESCE(OLD.left_on, OLD.departure)" : ""}) n
    WHERE n.night >= NEW.arrival AND n.night < COALESCE(NEW.left_on, NEW.departure)
      AND EXISTS (SELECT 1 FROM occupied WHERE source = 'booking' AND id = NEW.id)
      ${heldBefore ? `AND NOT ((OLD.status IN ${CERTAIN} OR (OLD.status = 'REQUESTED' AND OLD.hold_until > ${SQL_NOW})) AND OLD.test = NEW.test
        AND OLD.room_id = NEW.room_id AND OLD.units >= NEW.units AND n.night >= OLD.arrival AND n.night < COALESCE(OLD.left_on, OLD.departure))` : ""}
      AND (SELECT SUM(o.units) FROM occupied o WHERE o.room_id = NEW.room_id AND (o.test IS NULL OR o.test = NEW.test) AND o.start <= n.night AND o.end > n.night)
        > (SELECT units FROM rooms WHERE id = NEW.room_id));`;
const SAFE_BOOKINGS = `
ALTER TABLE bookings ADD COLUMN left_on TEXT; -- the guest left early or never came: free again from this night
ALTER TABLE bookings ADD COLUMN close_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE blocks ADD COLUMN uncovered_since TEXT; -- see applyFeed

CREATE VIEW occupied AS
  SELECT 'booking' AS source, id, room_id, test, arrival AS start, COALESCE(left_on, departure) AS end, units, NULL AS feed_id, 0 AS echo FROM bookings
    WHERE COALESCE(left_on, departure) > arrival AND (status IN ${CERTAIN} OR (status = 'REQUESTED' AND hold_until > ${SQL_NOW}))
  UNION ALL SELECT 'block', id, room_id, NULL, start, end, units, feed_id, echo FROM blocks;

CREATE TRIGGER bookings_not_oversold_new AFTER INSERT ON bookings BEGIN ${refuseOversold(false)} END;
CREATE TRIGGER bookings_not_oversold_change AFTER UPDATE OF status, test, arrival, departure, left_on, room_id, units, hold_until ON bookings BEGIN ${refuseOversold(true)} END;

CREATE TABLE booking_events (
  id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id), at TEXT NOT NULL, author TEXT NOT NULL,
  action TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}');
CREATE INDEX booking_events_booking ON booking_events(booking_id);
INSERT INTO booking_events (booking_id, at, author, action) SELECT id, created, CASE source WHEN 'site' THEN 'Guest' ELSE 'Back office' END, 'created' FROM bookings;
CREATE TRIGGER booking_events_never_change BEFORE UPDATE ON booking_events BEGIN SELECT RAISE(ABORT, 'History is never changed'); END;
CREATE TRIGGER booking_events_never_deleted BEFORE DELETE ON booking_events BEGIN SELECT RAISE(ABORT, 'History is never deleted'); END;
`;

export const MIGRATIONS = [FIRST_TABLES, MANUAL_PAYMENTS, SAFE_BOOKINGS];

const versionOf = (db) => db.prepare("PRAGMA user_version").get().user_version;

/** Copies the database to a new file and checks that the copy can be read. Returns the file. */
export function copyDatabase(db, file) {
  mkdirSync(path.dirname(file), { recursive: true });
  if (existsSync(file)) unlinkSync(file);
  db.exec(`VACUUM INTO '${file.replaceAll("'", "''")}'`);
  const copy = new DatabaseSync(file, { readOnly: true });
  try {
    const { integrity_check: answer } = copy.prepare("PRAGMA integrity_check").get();
    if (answer !== "ok") throw new Error(`The backup ${file} is damaged: ${answer}`);
  } finally {
    copy.close();
  }
  return file;
}

/** Brings the database to the current version. Each step fully succeeds or leaves the data as it was. */
export function migrate(db, { backupDir, steps = MIGRATIONS, log = console.log } = {}) {
  let version = versionOf(db);
  if (version > steps.length) throw new Error(`This database is at version ${version}, but this copy of Mirava only knows version ${steps.length}. Install the newer version of the site.`);
  if (version === steps.length) return version;
  const hasData = db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get().n > 0;
  if (hasData && backupDir) {
    const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
    log(`Updating the database. Copy of the current one: ${copyDatabase(db, path.join(backupDir, `before-v${steps.length}-${stamp}.db`))}`);
  }
  db.exec("PRAGMA foreign_keys = OFF"); // tables are rebuilt; links are checked before the step is accepted
  try {
    while (version < steps.length) {
      db.exec("BEGIN EXCLUSIVE");
      try {
        version = versionOf(db); // another process may just have done it
        if (version < steps.length) {
          db.exec(steps[version]);
          const broken = db.prepare("PRAGMA foreign_key_check").all();
          if (broken.length) throw new Error(`Step ${version + 1} would leave ${broken.length} broken links`);
          version += 1;
          db.exec(`PRAGMA user_version = ${version}`);
        }
        db.exec("COMMIT");
      } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw error;
      }
    }
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
  return version;
}
