import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let held = null;
let users = 0;
/**
 * Only one copy of the site may work on a data folder: two would write to guests twice and lose count of sign-in tries.
 * The system lets go of the lock when the program ends, even after a crash. Returns a function that lets go, or null.
 */
export function holdFolder(dir, patience = 10000) {
  if (!held) {
    const lock = new DatabaseSync(path.join(dir, "site.lock"));
    try { lock.exec(`PRAGMA busy_timeout=${patience}; BEGIN EXCLUSIVE`); } catch { lock.close(); return null; }
    held = lock;
  }
  users += 1; // the development server starts its next self before it stops the old one
  let mine = true;
  return () => {
    if (!mine) return;
    mine = false;
    users -= 1;
    if (!users) { held.close(); held = null; }
  };
}
