import { day, folder, guest } from "./test-setup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gzipSync, gunzipSync } from "node:zlib";

const { all, db, get, run, saveSetting, update } = await import("./db.js");
const { env } = await import("./env.js");
const { fingerprint, openBackup, pack, unpack } = await import("./archive.js");
const { backupIfDue, backupsIn, backupStatus, makeBackup } = await import("./backup.js");
const { byId, createBooking, createManual, saveCheckin } = await import("./bookings.js");
const { recordPayment } = await import("./payments.js");
const { eraseGuest } = await import("./guests.js");
const { holdFolder } = await import("./lock.js");
const { logError } = await import("./log.js");

const uploads = path.join(folder, "uploads"), backups = path.join(folder, "backups");
const room = get("SELECT * FROM rooms ORDER BY id");
const photo = (size) => { const name = randomBytes(10).toString("hex") + ".jpg"; writeFileSync(path.join(uploads, name), randomBytes(size)); return name; };
let count = 0;
const empty = () => { const dir = path.join(folder, `empty-${++count}`); mkdirSync(dir); return dir; };
const command = (script, args = [], more = {}) => {
  const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", path.resolve(script), ...args], { env: { ...process.env, ...more }, encoding: "utf8" });
  return { code: r.status, text: r.stdout + r.stderr };
};
/** Every row of every table, to compare two databases. */
const rowsOf = (file, except = []) => {
  const one = new DatabaseSync(file, { readOnly: true });
  try {
    const tables = one.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name).filter((t) => !except.includes(t));
    return Object.fromEntries(tables.map((t) => [t, one.prepare(`SELECT * FROM "${t}"`).all().map((r) => ({ ...r }))]));
  } finally { one.close(); }
};

// A house that has lived a little: a paid stay with identity details, a waiting request, photos of odd sizes, a session.
const first = createManual({ ...guest, name: "Ines Haddad", guests: 1, roomId: room.id, arrival: day(3), departure: day(7) }, "Tester");
recordPayment(byId(first.id), { amount: 200, method: "cash", kind: "deposit", paid_on: day(0) }, { name: "Tester", role: "OWNER" });
saveSetting("onlineCheckin", true);
saveCheckin(byId(first.id), [{ name: "Ines Haddad", birth: "1990-01-01", nationality: "France", documentType: "Passport", documentNumber: "19AB12345" }]);
const past = createManual({ ...guest, name: "Omar Past", guests: 1, roomId: room.id, arrival: day(-9), departure: day(-5) }, "Tester");
update("bookings", past.id, { status: "CHECKED_OUT" });
recordPayment(byId(past.id), { amount: byId(past.id).total, method: "cash", kind: "payment", paid_on: day(-5) }, { name: "Tester", role: "OWNER" });
createBooking({ ...guest, guests: 1, profile: "international", roomId: room.id, arrival: day(20), departure: day(24) });
const photos = [photo(512), photo(1), photo(70001), photo(300000)];
saveSetting("photos", { s1: "/uploads/" + photos[0] });
let good; // the backup the tests below use

test("a backup holds the database and the photos, and has been opened again", async () => {
  good = await makeBackup();
  const dir = empty();
  const list = await openBackup(good, dir);
  assert.deepEqual(list.files.map((f) => f.name).sort(), ["house.db", ...photos.map((p) => "uploads/" + p)].sort());
  assert.deepEqual([list.rows.bookings, list.rows.payments, list.rows.checkins], [3, 2, 1]);
  for (const p of photos) assert.equal(await fingerprint(path.join(dir, "uploads", p)), await fingerprint(path.join(uploads, p)));
  const s = backupStatus();
  assert.deepEqual([s.problem, s.photos, s.secondPlace], [null, 4, false]);
  assert.ok(!readdirSync(backups).some((f) => f.startsWith(".work-")));
  assert.ok(!gunzipSync(readFileSync(good)).includes("19AB12345")); // identity details stay encrypted inside
});

test("any archive program can open a backup", { skip: spawnSync("tar", ["--version"]).status !== 0 && "no tar here" }, () => {
  const r = spawnSync("tar", ["-tzf", path.basename(good)], { cwd: backups, encoding: "utf8" });
  assert.deepEqual(r.stdout.trim().split(/\r?\n/).sort(), ["house.db", "manifest.json", ...photos.map((p) => "uploads/" + p)].sort(), r.stderr);
});

test("a damaged, shortened or foreign file is refused", async () => {
  const file = path.join(folder, "bad.tar.gz");
  const refuses = async (bytes, why) => { writeFileSync(file, bytes); await assert.rejects(openBackup(file, empty()), why); };
  const whole = readFileSync(good), plain = gunzipSync(whole);
  await refuses(whole.subarray(0, whole.length / 2), /cut short/);
  await refuses(randomBytes(4000), /cannot be used/);
  const changed = Buffer.from(plain);
  changed[plain.length - 200000] ^= 1; // inside the last photo
  await refuses(gzipSync(changed), /not what was saved/);
  const evil = Buffer.from(plain);
  evil.fill(0, 0, 100);
  evil.write("../../evil.txt", 0);
  await refuses(gzipSync(evil), /it holds "\.\.\/\.\.\/evil\.txt"/);
  const list = path.join(empty(), "manifest.json");
  writeFileSync(list, JSON.stringify({ files: [{ name: "house.db" }, { name: "uploads/" + photos[0] }] }));
  await pack([{ name: "manifest.json", from: list }, { name: "house.db", from: path.join(folder, "mirava.db") }], file);
  await assert.rejects(openBackup(file, empty()), /files are missing/);
  await unpack(good, empty()); // and the good one still opens
});

test("copies go to a second place, are compared, and a missing disk is reported", async () => {
  env.backupCopyDir = path.join(folder, "not-plugged-in");
  await makeBackup();
  assert.deepEqual([backupStatus().problem, backupStatus().copyProblem, existsSync(env.backupCopyDir)], [null, "missing", false]);
  mkdirSync(env.backupCopyDir);
  await backupIfDue(); // an hour later the disk is back
  assert.equal(backupStatus().copyProblem, null);
  assert.deepEqual(backupsIn(env.backupCopyDir), backupsIn(backups).slice(-1));
  assert.equal(await fingerprint(path.join(env.backupCopyDir, backupsIn(backups).at(-1))), await fingerprint(path.join(backups, backupsIn(backups).at(-1))));
  env.backupCopyDir = "";
});

test("one backup a day, two weeks of them, and never none", async () => {
  const before = backupsIn(backups).length;
  await backupIfDue();
  assert.equal(backupsIn(backups).length, before);
  const old = (n) => `house-${new Date(Date.now() - n * 864e5).toISOString().slice(0, 19).replaceAll(":", "-")}Z.tar.gz`;
  for (const n of [40, 15, 13, 2]) writeFileSync(path.join(backups, old(n)), "x");
  const leftovers = ["mirava-2020-01-01.db", "before-v7-2020-01-01T00-00-00.db"];
  for (const f of leftovers) { writeFileSync(path.join(backups, f), "x"); utimesSync(path.join(backups, f), 1, 1); }
  await makeBackup();
  const names = backupsIn(backups);
  assert.deepEqual([names.includes(old(40)), names.length >= 3, leftovers.some((f) => existsSync(path.join(backups, f)))], [false, true, false]);
  assert.equal(names.filter((f) => f < old(14)).length, 0);
  // A site that was switched off for a month still has its last one.
  for (const f of names) if (path.join(backups, f) !== good) rmSync(path.join(backups, f));
  assert.equal(backupsIn(backups).length, 1);
  assert.equal(backupStatus().problem, null);
  const last = JSON.parse(readFileSync(path.join(backups, "last.json"), "utf8"));
  writeFileSync(path.join(backups, "last.json"), JSON.stringify({ ...last, made: new Date(Date.now() - 27 * 36e5).toISOString() }));
  assert.equal(backupStatus().problem, "late");
  writeFileSync(path.join(backups, "last.json"), JSON.stringify(last));
});

test("logs name no guest and show no private link", () => {
  const lines = [], was = console.error;
  console.error = (x) => lines.push(x);
  try { logError("POST /api/bookings", Object.assign(new Error("550 <ines@example.test> unknown, see /en/booking?ref=MIR-1&key=abc123"), { rejected: ["ines@example.test"] })); } finally { console.error = was; }
  assert.match(lines[0], /^\d{4}-.*POST \/api\/bookings: Error: 550 <<address>> unknown.*key=<hidden>/);
  assert.ok(!/ines|abc123/.test(lines.join()));
});

test("only one copy of the site works on a folder, and a running site is never restored over", () => {
  const letGo = holdFolder(folder, 100);
  const r = command("server/restore.js", [good]);
  assert.deepEqual([r.code, /The site is running/.test(r.text)], [1, true], r.text);
  letGo();
});

test("the real program: starts, says it is healthy, refuses a second copy, stops cleanly", { timeout: 60000 }, async () => {
  const home = empty(), port = 20000 + Math.floor(Math.random() * 20000), data = path.join(home, "data");
  mkdirSync(path.join(home, "dist"));
  writeFileSync(path.join(home, "dist", "index.html"), "<!doctype html><html><head><title>x</title></head><body></body></html>");
  const start = () => {
    const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.resolve("server/index.js")], { cwd: home, env: { ...process.env, DATA_DIR: data, PORT: String(port) } });
    child.text = "";
    for (const out of [child.stdout, child.stderr]) out.on("data", (d) => { child.text += d; });
    child.ended = new Promise((done) => child.on("exit", done));
    return child;
  };
  const site = start();
  try {
    for (let i = 0; i < 100 && !/is running on/.test(site.text); i++) await new Promise((r) => setTimeout(r, 100));
    const answer = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.deepEqual([answer.status, await answer.json()], [200, { ok: true }]);
    const second = start();
    assert.equal(await second.ended, 1);
    assert.match(second.text, /Another copy of the site is already working/);
    for (let i = 0; i < 100 && !backupsIn(path.join(data, "backups")).length; i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(backupsIn(path.join(data, "backups")).length, 1); // the first backup is made at once
  } finally { site.kill("SIGTERM"); }
  const code = await site.ended;
  if (process.platform !== "win32") { // Windows ends programs without asking them
    assert.equal(code, 0);
    assert.match(site.text, /The site has stopped/);
  }
});

test("restored on a new computer, the house is the same", async () => {
  const original = path.join(empty(), "original.db");
  copyFileSync(path.join(folder, "mirava.db"), original);
  const data = path.join(empty(), "data");
  mkdirSync(data);
  copyFileSync(path.join(folder, "data.key"), path.join(data, "data.key"));
  const saved = await makeBackup();
  const r = command("server/restore.js", [saved], { DATA_DIR: data });
  assert.equal(r.code, 0, r.text);
  assert.ok(!/CANNOT BE READ/.test(r.text), r.text);
  const changing = ["sessions", "outbox", "activity"];
  assert.deepEqual(rowsOf(path.join(data, "mirava.db"), changing), rowsOf(original, changing));
  assert.deepEqual(readdirSync(path.join(data, "uploads")).sort(), [...photos].sort());
  for (const p of photos) assert.equal(await fingerprint(path.join(data, "uploads", p)), await fingerprint(path.join(uploads, p)));
  rmSync(path.join(data, "data.key"));
  assert.match(command("server/restore.js", [saved], { DATA_DIR: data }).text, /IDENTITY DETAILS CANNOT BE READ/);
});

test("restored over a site that went on: erased guests stay erased, nothing leaves twice, the present is set aside", () => {
  const list = command("server/restore.js").text;
  assert.ok(list.includes(path.basename(good)));
  run("INSERT INTO sessions (id, user_id, created, seen, expires) SELECT 'old', id, '2020', '2020', '2999' FROM users LIMIT 1");
  eraseGuest(byId(past.id).guest_id, "Owner");
  createManual({ ...guest, name: "Later Guest", guests: 1, roomId: room.id, arrival: day(40), departure: day(44) }, "Tester");
  rmSync(path.join(uploads, photos[1]));
  assert.equal(all("SELECT id FROM bookings").length, 4);
  db.close(); // the site stops
  const r = command("server/restore.js", [path.basename(good)]); // a bare name is looked for among the backups
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /with 3 booking\(s\)/);
  const now = rowsOf(path.join(folder, "mirava.db"));
  assert.deepEqual(now.bookings.map((b) => b.name), ["Ines Haddad", "Client effacé", "Test Guest"]);
  assert.match(r.text, new RegExp(`erased again: ${past.ref}`));
  assert.equal(now.sessions.length, 0);
  assert.ok(now.outbox.length && now.outbox.every((m) => m.sent || m.gave_up));
  assert.ok(existsSync(path.join(uploads, photos[1])));
  const aside = readdirSync(folder).find((f) => f.startsWith("before-restore-"));
  assert.equal(rowsOf(path.join(folder, aside, "mirava.db")).bookings.length, 4);
  assert.ok(!readdirSync(folder).some((f) => f.startsWith("restoring-")));
});
