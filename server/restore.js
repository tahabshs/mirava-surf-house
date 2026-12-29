// Run on the server, with the site stopped: npm run restore <backup file>
// Without a file, lists the backups there are. What is in place now is set aside, never deleted.
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { DATABASE, inspect, openBackup } from "./archive.js";
import { env } from "./env.js";
import { holdFolder } from "./lock.js";

const say = (text = "") => console.log(text && "  " + text);
const stop = (message) => { console.error(`\n  ${message}\n`); process.exit(1); };
const { dataDir } = env;
const DATABASE_HERE = path.join(dataDir, "mirava.db");

function listBackups() {
  for (const dir of [path.join(dataDir, "backups"), env.backupCopyDir].filter((d) => d && existsSync(d))) {
    const files = readdirSync(dir).filter((f) => /^house-.*\.tar\.gz$|^before-v.*\.db$/.test(f)).sort();
    say(`${dir}: ${files.length ? "" : "nothing"}`);
    for (const f of files) say(`  ${f}  (${(statSync(path.join(dir, f)).size / 2 ** 20).toFixed(1)} MB)`);
  }
  say("\n  To bring one back, stop the site, then: npm run restore <file>\n");
}

/** What the older copy cannot know: guests erased since, open sessions, and messages that have left meanwhile. */
async function tidy(made, aside) {
  const { all, get, now, run } = await import("./db.js"); // opens the restored database, and brings it up to date when it is older than the site
  const { eraseGuest } = await import("./guests.js");
  const { logActivity } = await import("./history.js");
  run("DELETE FROM sessions");
  const { changes: held } = run("UPDATE outbox SET gave_up=?, error='Restored from a backup: it may have been sent already' WHERE sent IS NULL AND gave_up IS NULL", now());
  const again = [];
  const byHand = [];
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const before = new DatabaseSync(path.join(aside, "mirava.db"), { readOnly: true });
    for (const { data } of before.prepare("SELECT data FROM activity WHERE action='guest_erased' AND at>?").all(made)) {
      const refs = JSON.parse(data).bookings;
      const guest = refs.map((ref) => get("SELECT guest_id FROM bookings WHERE ref=?", ref)?.guest_id).find(Boolean);
      if (!guest) continue;
      try { eraseGuest(guest, "Restore"); again.push(...refs); } catch { byHand.push(...refs); }
    }
    before.close();
  } catch { say("The list of guests erased since that backup could not be read. Erase them again if there were any."); }
  logActivity("Server command", "restored", { made });
  const secrets = all("SELECT booking_id, data FROM checkins");
  const readable = secrets.length ? await canOpen(secrets[0]) : true;
  return { held, again, byHand, readable, bookings: get("SELECT COUNT(*) n FROM bookings").n };
}
async function canOpen(row) {
  if (!env.dataKey && !existsSync(path.join(dataDir, "data.key"))) return false; // asking would make a new key
  return (await import("./vault.js")).unseal(row.data, row.booking_id) !== null;
}

async function restore(file) {
  if (!existsSync(file)) stop(`There is no file ${file}`);
  mkdirSync(dataDir, { recursive: true });
  const letGo = holdFolder(dataDir, 500);
  if (!letGo) stop("The site is running. Stop it first, then run this again.");

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fresh = path.join(dataDir, `restoring-${stamp}`);
  mkdirSync(fresh);
  let made;
  const onlyDatabase = file.endsWith(".db"); // the copy made before an update holds no photos: those in place stay
  try {
    if (onlyDatabase) {
      copyFileSync(file, path.join(fresh, DATABASE));
      inspect(path.join(fresh, DATABASE));
      made = statSync(file).mtime.toISOString();
    } else ({ made } = await openBackup(file, fresh));
  } catch (error) {
    rmSync(fresh, { recursive: true, force: true });
    stop(`${error.message}\n  Nothing was changed.`);
  }

  const aside = path.join(dataDir, `before-restore-${stamp}`);
  mkdirSync(aside);
  const moved = [];
  const move = (from, to) => { if (existsSync(from)) { renameSync(from, to); moved.push([from, to]); } };
  try {
    for (const f of ["mirava.db", "mirava.db-journal"]) move(path.join(dataDir, f), path.join(aside, f));
    if (!onlyDatabase) { move(path.join(dataDir, "uploads"), path.join(aside, "uploads")); move(path.join(fresh, "uploads"), path.join(dataDir, "uploads")); }
    move(path.join(fresh, DATABASE), DATABASE_HERE);
  } catch (error) {
    for (const [from, to] of moved.reverse()) renameSync(to, from);
    stop(`The files could not be put in place (${error.message}). Everything was put back as it was.`);
  }
  rmSync(fresh, { recursive: true, force: true });

  const { held, again, byHand, readable, bookings } = await tidy(made, aside);
  letGo();
  say(`\n  Restored: the site as it was on ${made.slice(0, 16).replace("T", " ")} UTC, with ${bookings} booking(s).`);
  say(`What was in place before is kept in ${aside}`);
  say("Everybody has to sign in again.");
  if (held) say(`${held} e-mail(s) were waiting at that time. They are not sent by themselves: look at them on the dashboard.`);
  if (again.length) say(`Guests erased since then were erased again: ${again.join(", ")}`);
  if (byHand.length) say(`THESE GUESTS WERE ERASED SINCE AND ARE BACK. Erase them by hand: ${byHand.join(", ")}`);
  if (!readable) say("IDENTITY DETAILS CANNOT BE READ: the key on this server is not the one that wrote them. Put back the right DATA_KEY or data.key.");
  say("Bookings made after that date are missing. Compare with the e-mails received, Airbnb and Booking, then start the site.\n");
}

const [wanted] = process.argv.slice(2);
if (!wanted) listBackups();
else await restore([wanted, path.join(dataDir, "backups", wanted)].map((f) => path.resolve(f)).find(existsSync) || path.resolve(wanted));
process.exit(0);
