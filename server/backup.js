// Daily copies of everything the house cannot afford to lose. How to bring one back: server/restore.js.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DATABASE, fingerprint, inspect, MANIFEST, openBackup, pack, PHOTO } from "./archive.js";
import { db } from "./db.js";
import { env } from "./env.js";
import { logError } from "./log.js";
import { copyDatabase } from "./migrations.js";

const folder = path.join(env.dataDir, "backups");
const uploads = path.join(env.dataDir, "uploads");
const stateFile = path.join(folder, "last.json");
export const BACKUP = /^house-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)Z\.tar\.gz$/;
const HOUR = 36e5;
const madeOn = (name) => Date.parse(name.replace(BACKUP, "$1T$2:$3:$4Z"));
export const backupsIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => BACKUP.test(f)).sort() : []);

/** Older copies go, but never the last one. They hold personal data, also of guests erased since. */
function prune(dir) {
  const old = (time) => time < Date.now() - env.backupDays * 24 * HOUR;
  for (const f of backupsIn(dir).slice(0, -1)) if (old(madeOn(f))) unlinkSync(path.join(dir, f));
}
/** What updates, restores and earlier versions of the site left behind. */
function pruneLeftovers() {
  const old = (file) => statSync(file).mtimeMs < Date.now() - env.backupDays * 24 * HOUR;
  for (const f of readdirSync(folder)) {
    const file = path.join(folder, f);
    if (/^(before-v\d+-|mirava-\d).*\.db$/.test(f) && old(file)) unlinkSync(file);
    if (f.startsWith(".work-") && statSync(file).mtimeMs < Date.now() - HOUR) rmSync(file, { recursive: true, force: true }); // a backup that was cut short
  }
  for (const f of readdirSync(env.dataDir)) if (/^before-restore-/.test(f) && old(path.join(env.dataDir, f))) rmSync(path.join(env.dataDir, f), { recursive: true, force: true });
}

const readState = () => { try { return JSON.parse(readFileSync(stateFile, "utf8")); } catch { return {}; } };
const writeState = (change) => writeFileSync(stateFile, JSON.stringify({ ...readState(), ...change }, null, 2));

/** The second place is never created: if a disk is not there, its folder would quietly be made on this one. */
async function copyAway(name) {
  const { backupCopyDir: dir } = env;
  if (!dir) return;
  try {
    if (!existsSync(dir)) throw Object.assign(new Error(`BACKUP_COPY_DIR is not there: ${dir}`), { reason: "missing" });
    const target = path.join(dir, name);
    copyFileSync(path.join(folder, name), target + ".part");
    if ((await fingerprint(target + ".part")) !== (await fingerprint(path.join(folder, name)))) throw new Error("The second copy is not the same as the first");
    renameSync(target + ".part", target);
    prune(dir);
    writeState({ copied: new Date().toISOString(), copyProblem: null });
  } catch (error) {
    logError("Second copy of the backup", error);
    writeState({ copyProblem: error.reason || "failed" });
  }
}

async function make() {
  mkdirSync(folder, { recursive: true });
  const work = mkdtempSync(path.join(folder, ".work-"));
  try {
    const database = copyDatabase(db, path.join(work, DATABASE));
    const photos = readdirSync(uploads).filter((f) => PHOTO.test(f)); // read after the database, so none it names is missing
    const files = [{ name: DATABASE, from: database }, ...photos.map((f) => ({ name: "uploads/" + f, from: path.join(uploads, f) }))];
    const list = [];
    for (const f of files) list.push({ name: f.name, size: statSync(f.from).size, sha256: await fingerprint(f.from) });
    const made = new Date().toISOString();
    writeFileSync(path.join(work, MANIFEST), JSON.stringify({ made, ...inspect(database), files: list }, null, 2));
    const archive = path.join(work, "backup.tar.gz");
    await pack([{ name: MANIFEST, from: path.join(work, MANIFEST) }, ...files], archive);
    await openBackup(archive, path.join(work, "check")); // a copy counts only once it has been opened again
    const name = `house-${made.slice(0, 19).replaceAll(":", "-")}Z.tar.gz`;
    const { size } = statSync(archive);
    renameSync(archive, path.join(folder, name));
    writeState({ made, name, size, photos: photos.length, problem: null });
    prune(folder);
    pruneLeftovers();
    await copyAway(name);
    return path.join(folder, name);
  } catch (error) {
    writeState({ problem: error.code === "ENOSPC" ? "full" : "failed" });
    throw error;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

let working = null;
/** Makes a backup, or waits for the one being made. Returns its file. */
export const makeBackup = () => (working ||= make().finally(() => { working = null; }));
export const backupResting = () => working?.catch(() => {});

/** Called every hour: one backup a day, and a new try every hour after a failure. */
export async function backupIfDue() {
  const last = backupsIn(folder).at(-1);
  const { problem, copyProblem } = readState();
  if (!last || problem || Date.now() - madeOn(last) > 23.5 * HOUR) await makeBackup();
  else if (env.backupCopyDir && (copyProblem || !existsSync(path.join(env.backupCopyDir, last)))) await copyAway(last);
}

const LOW = 500 * 2 ** 20;
/** For the owner: when the last backup was made, and what is wrong with them. */
export function backupStatus() {
  const { made = null, size = 0, photos = 0, problem = null, copied = null, copyProblem = null } = readState();
  const { bavail, bsize } = statfsSync(env.dataDir);
  const late = !made || Date.now() - Date.parse(made) > 26 * HOUR;
  return { made, size, photos, problem: problem || (late ? "late" : null), secondPlace: Boolean(env.backupCopyDir), copied, copyProblem: env.backupCopyDir ? copyProblem : null, diskLow: bavail * bsize < LOW };
}
