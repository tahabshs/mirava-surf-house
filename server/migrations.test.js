import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { copyDatabase, migrate, MIGRATIONS } from "./migrations.js";

const quiet = () => {};
const seal = (value, owner) => `sealed ${owner} ${JSON.stringify(value)}`;
/** A database exactly as the first version of the site wrote it, with every kind of booking and payment. */
function oldDatabase() {
  const dir = mkdtempSync(path.join(tmpdir(), "mirava-old-"));
  const db = new DatabaseSync(path.join(dir, "mirava.db"));
  db.exec(MIGRATIONS[0]);
  db.exec(`INSERT INTO rooms (id, kind, units, capacity, price, bath, name, text) VALUES (1,'shared',6,1,180,'shared','{"en":"Dorm"}','{"en":""}');
           INSERT INTO settings VALUES ('depositPercent','30'), ('secret','"old"');`);
  const booking = db.prepare("INSERT INTO bookings (id, ref, token, created, status, test, lang, profile, arrival, departure, guests, room_id, units, name, email, phone, lines, total, due_now, paid, refund_due) VALUES (?,?,?,'2026-01-01T10:00:00.000Z',?,0,'fr','international','2026-05-01','2026-05-05',2,1,2,'A','a@b.co','0600000000','[]',?,?,?,?)");
  booking.run(1, "MIR-1", "t1", "confirmed", 1001, 301, 301, 0); // deposit paid online
  booking.run(2, "MIR-2", "t2", "pending", 1000, 300, 0, 0);
  booking.run(3, "MIR-3", "t3", "requested", 1000, 300, 0, 0);
  booking.run(4, "MIR-4", "t4", "cancelled", 1000, 1000, 400, 250); // paid 1000, 600 returned, 250 still to return
  booking.run(5, "MIR-5", "t5", "expired", 1000, 300, 0, 0);
  booking.run(6, "MIR-6", "t6", "confirmed", 1000, 0, 500, 0); // taken by the team
  const pay = db.prepare("INSERT INTO payments (booking_id, oid, created, amount, method, status, detail) VALUES (?,?,'2026-01-02T10:00:00.000Z',?,?,?,?)");
  pay.run(1, "o1", 301, "cmi", "failed", "");
  pay.run(1, "o2", 301, "cmi", "paid", "T1");
  pay.run(2, "o3", 300, "cmi", "started", "");
  pay.run(4, "o4", 1000, "cmi", "paid", "");
  pay.run(4, null, -600, "refund", "paid", "");
  pay.run(6, null, 500, "cash", "paid", "");
  db.exec("INSERT INTO checkins (booking_id, created, data) VALUES (1,'2026-01-03','[{\"documentNumber\":\"AB123\"}]')");
  return { db, dir, backups: path.join(dir, "backups") };
}

test("the old database becomes the new one: statuses, received money, no online payment", () => {
  const { db, backups } = oldDatabase();
  assert.equal(migrate(db, { backupDir: backups, log: quiet, seal }), MIGRATIONS.length);
  const stays = Object.fromEntries(db.prepare("SELECT * FROM stays").all().map((b) => [b.id, b]));
  assert.deepEqual(Object.values(stays).map((b) => b.status), ["CONFIRMED", "EXPIRED", "REQUESTED", "CANCELLED", "EXPIRED", "CONFIRMED"]);
  assert.deepEqual([stays[1].paid, stays[1].deposit, stays[1].payment_status], [301, 301, "DEPOSIT_RECEIVED"]);
  assert.deepEqual([stays[4].paid, stays[4].refunded, stays[4].refund_due], [400, 600, 250]);
  assert.deepEqual([stays[6].paid, stays[6].deposit, stays[6].payment_status], [500, 0, "PARTIALLY_PAID"]);
  const lines = db.prepare("SELECT booking_id, kind, amount, method FROM payments ORDER BY id").all().map((p) => Object.values(p).join(" "));
  assert.deepEqual(lines, ["1 deposit 301 card", "4 payment 1000 card", "4 refund -600 other", "6 payment 500 cash"]);
  const columns = db.prepare("SELECT name FROM pragma_table_info('bookings') UNION SELECT name FROM pragma_table_info('payments')").all().map((c) => c.name);
  for (const gone of ["due_now", "oid", "detail"]) assert.ok(!columns.includes(gone), gone);
  assert.equal(db.prepare("SELECT data FROM checkins").get().data, 'sealed 1 [{"documentNumber":"AB123"}]');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM settings WHERE key='secret'").get().n, 0);
  assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
});

test("a copy of the old database is kept, and it opens", () => {
  const { db, backups } = oldDatabase();
  migrate(db, { backupDir: backups, log: quiet, seal });
  const [file] = readdirSync(backups);
  const copy = new DatabaseSync(path.join(backups, file), { readOnly: true });
  assert.equal(copy.prepare("SELECT COUNT(*) n FROM payments WHERE oid IS NOT NULL").get().n, 4);
  assert.equal(copy.prepare("PRAGMA user_version").get().user_version, 0);
  copy.close();
  assert.equal(migrate(db, { backupDir: backups, log: quiet, seal }), MIGRATIONS.length); // nothing left to do
  assert.equal(readdirSync(backups).length, 1);
});

test("a step that fails leaves every row and table as it was", () => {
  const { db, backups } = oldDatabase();
  db.exec("UPDATE bookings SET status='unknown' WHERE id=5"); // refused by the new rules, halfway through the step
  const snapshot = () => JSON.stringify([db.prepare("SELECT sql FROM sqlite_master ORDER BY name").all(), db.prepare("SELECT * FROM bookings").all(), db.prepare("SELECT * FROM payments").all()]);
  const before = snapshot();
  assert.throws(() => migrate(db, { backupDir: backups, log: quiet, seal }), /CHECK constraint/);
  assert.equal(snapshot(), before);
  assert.equal(db.isTransaction, false);
  assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
});

test("a step that would break links between tables is refused", () => {
  const { db } = oldDatabase();
  migrate(db, { log: quiet, seal });
  assert.throws(() => migrate(db, { steps: [...MIGRATIONS, "DELETE FROM rooms"], log: quiet, seal }), /broken links/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM rooms").get().n, 1);
});

test("a database written by a newer version is left alone", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA user_version = 99");
  assert.throws(() => migrate(db, { log: quiet, seal }), /newer version/);
});

test("a new, empty database needs no backup", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mirava-new-"));
  const db = new DatabaseSync(path.join(dir, "mirava.db"));
  assert.equal(migrate(db, { backupDir: path.join(dir, "backups"), log: quiet, seal }), MIGRATIONS.length);
  assert.equal(existsSync(path.join(dir, "backups")), false);
  assert.ok(existsSync(copyDatabase(db, path.join(dir, "it's a copy.db"))));
});

test("old bookings are linked to people without mixing two of them", () => {
  const { db, backups } = oldDatabase();
  const who = db.prepare("UPDATE bookings SET name=?, email=?, phone=? WHERE id=?");
  who.run("Nora Alaoui", "nora@example.test", "+212 612 345 678", 1);
  who.run("N. Alaoui", "NORA@example.test", "", 2); // same e-mail
  who.run("Nora", "", "0612345678", 3); // same phone and first name, no e-mail
  who.run("Omar Alaoui", "", "0612345678", 4); // same phone, someone else
  who.run("Nora Alaoui", "other@example.test", "0612345678", 5); // another e-mail
  who.run("Walk-in", "", "", 6);
  migrate(db, { backupDir: backups, log: quiet, seal });
  const ids = db.prepare("SELECT guest_id FROM bookings ORDER BY id").all().map((b) => b.guest_id);
  assert.deepEqual([ids[1], ids[2]], [ids[0], ids[0]]);
  assert.equal(new Set(ids).size, 4);
  assert.equal(db.prepare("SELECT name FROM guests WHERE id=?").get(ids[0]).name, "Nora Alaoui");
  db.close();
});
