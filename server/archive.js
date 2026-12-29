// A backup is one .tar.gz file: the database, the photos, and a list of both with their fingerprints. Any archive program opens it.
// Nothing here touches the running site, so that a restore can use it too.
import { createHash } from "node:crypto";
import { closeSync, createReadStream, createWriteStream, mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

export const DATABASE = "house.db";
export const MANIFEST = "manifest.json";
export const PHOTO = /^[0-9a-f]{20}\.(jpg|png|webp)$/;
/** The only names that may come out of an archive: nothing can be written outside its folder. */
const allowed = (name) => name === DATABASE || name === MANIFEST || (name.startsWith("uploads/") && PHOTO.test(name.slice(8)));
const damaged = (why) => new Error(`This backup cannot be used: ${why}`);

export async function fingerprint(file) {
  const hash = createHash("sha256");
  for await (const part of createReadStream(file)) hash.update(part);
  return hash.digest("hex");
}

/* ---------- the tar format: a block of 512 bytes names a file, then comes the file, filled up to whole blocks ---------- */

const BLOCK = 512;
const filling = (size) => (BLOCK - (size % BLOCK)) % BLOCK;
function header(name, size) {
  const h = Buffer.alloc(BLOCK);
  const octal = (n, at, length) => h.write(n.toString(8).padStart(length - 1, "0"), at, "latin1");
  h.write(name, 0, "latin1");
  octal(0o600, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(Math.floor(Date.now() / 1000), 136, 12);
  h.write("        0", 148, "latin1"); // the sum of all bytes is counted with spaces in its own place
  h.write("ustar\u000000", 257, "latin1");
  h.write(h.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0") + "\u0000 ", 148, "latin1");
  return h;
}

/** `files` is a list of { name, from }. */
export function pack(files, target) {
  return pipeline(async function* () {
    for (const { name, from } of files) {
      const { size } = statSync(from);
      let sent = 0;
      yield header(name, size);
      for await (const part of createReadStream(from)) { sent += part.length; yield part; }
      if (sent !== size) throw new Error(`${name} changed while it was being copied`);
      yield Buffer.alloc(filling(size));
    }
    yield Buffer.alloc(BLOCK * 2);
  }, createGzip(), createWriteStream(target, { mode: 0o600 }));
}

export async function unpack(file, dir) {
  mkdirSync(path.join(dir, "uploads"), { recursive: true });
  let held = Buffer.alloc(0); // read, not used yet
  let out = null; // the file being written
  let left = 0; // how much of it is still to come
  let pad = 0; // the filling after it
  let skip = 0; // filling to jump over now
  let wrong = null; // what this function found, which the stream would report as "aborted"
  const take = (n) => { const part = held.subarray(0, n); held = held.subarray(part.length); return part; };
  /** Does one thing with what is held. False when more has to be read first. */
  const step = () => {
    if (skip) { skip -= take(skip).length; return !skip; }
    if (out !== null) {
      const part = take(left);
      writeFileSync(out, part);
      left -= part.length;
      if (left) return false;
      closeSync(out);
      out = null;
      skip = pad;
      return true;
    }
    if (held.length < BLOCK) return false;
    const h = take(BLOCK);
    if (h.every((byte) => byte === 0)) return true; // the end of the archive is empty blocks
    const name = h.toString("latin1", 0, 100).replace(/\0.*$/s, "");
    left = parseInt(h.toString("latin1", 124, 136), 8);
    if (!allowed(name) || h[156] !== 48 || !(left >= 0)) throw damaged(`it holds "${name.slice(0, 60)}", which no backup of this site does`);
    pad = filling(left);
    out = openSync(path.join(dir, name), "wx", 0o600);
    return true;
  };
  try {
    await pipeline(createReadStream(file), createGunzip(), async (source) => {
      for await (const part of source) {
        held = Buffer.concat([held, part]);
        try { while (step()); } catch (error) { wrong = error; throw error; }
      }
    });
    if (out !== null || skip) throw damaged("its end is missing");
  } catch (error) {
    throw wrong || (error.code?.startsWith?.("Z_") ? damaged("the file is cut short or changed") : error);
  } finally {
    if (out !== null) closeSync(out);
  }
}

/** Opens a database file without changing it, checks it, and counts its rows. */
export function inspect(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const answer = db.prepare("PRAGMA integrity_check").get().integrity_check;
    if (answer !== "ok") throw damaged(`the database is broken (${answer})`);
    if (db.prepare("PRAGMA foreign_key_check").all().length) throw damaged("the database has broken links");
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((t) => t.name);
    return { version: db.prepare("PRAGMA user_version").get().user_version, rows: Object.fromEntries(tables.map((t) => [t, db.prepare(`SELECT COUNT(*) n FROM "${t}"`).get().n])) };
  } finally {
    db.close();
  }
}

/** Unpacks a backup into an empty folder and proves that it is whole: every fingerprint, the database, the number of rows. */
export async function openBackup(file, dir) {
  await unpack(file, dir);
  const list = (() => { try { return JSON.parse(readFileSync(path.join(dir, MANIFEST), "utf8")); } catch { throw damaged("its list of files is missing"); } })();
  const found = [DATABASE, ...readdirSync(path.join(dir, "uploads")).map((f) => "uploads/" + f)].sort();
  if (JSON.stringify(list.files.map((f) => f.name).sort()) !== JSON.stringify(found)) throw damaged("files are missing");
  for (const f of list.files) if ((await fingerprint(path.join(dir, f.name))) !== f.sha256) throw damaged(`${f.name} is not what was saved`);
  const { version, rows } = inspect(path.join(dir, DATABASE));
  if (version !== list.version || JSON.stringify(rows) !== JSON.stringify(list.rows)) throw damaged("the database does not hold what was saved");
  return list;
}
