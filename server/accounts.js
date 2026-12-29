// People who may open the back office: passwords, sessions, sign-in limits.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ApiError, fail, text } from "./bookings.js";
import { all, get, insert, now, run, settings, transaction, update } from "./db.js";
import { logActivity } from "./history.js";
import { ROLES } from "./roles.js";
import { disguise } from "./vault.js";
import { slugOf } from "../shared/property.js";

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const later = (ms) => ago(-ms);
const MINUTE = 6e4, HOUR = 36e5;

/* ---------- passwords ---------- */

const COST = { N: 2 ** 15, r: 8, p: 3 }; // about 32 MB and half a second for each try
const derive = promisify(scrypt);
let line = Promise.resolve(); // one at a time, so many tries at once cannot fill the memory
function hashed(password, salt, { N, r, p }) {
  const job = line.then(() => derive(String(password).normalize("NFKC"), salt, 32, { N, r, p, maxmem: 256 * N * r }));
  line = job.catch(() => {});
  return job;
}
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await hashed(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}
async function matches(password, stored) {
  const [, N, r, p, salt, key] = stored.split("$");
  return timingSafeEqual(await hashed(password, Buffer.from(salt, "base64url"), { N: Number(N), r: Number(r), p: Number(p) }), Buffer.from(key, "base64url"));
}
/** Compared when the account does not exist, so the answer takes the same time and says nothing. */
const NOBODY = ["scrypt", COST.N, COST.r, COST.p, randomBytes(16).toString("base64url"), randomBytes(32).toString("base64url")].join("$");

const MIN_LENGTH = 12;
function checkPassword(password, user) {
  const p = typeof password === "string" ? password.normalize("NFKC") : "";
  const low = p.toLowerCase();
  if (p.length < MIN_LENGTH || p.length > 200) fail("password_length");
  if (new Set(low).size < 6 || low.includes(user.login.toLowerCase()) || low.startsWith(slugOf(settings())) || /^(password|motdepasse|azerty|qwerty|123456)/.test(low)) fail("password_weak");
}

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // no characters that look alike
const TEMPORARY_HOURS = 48;
/** Read aloud or copied once, then replaced by the person at the first sign-in. */
const temporaryPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("")).join("-");

/* ---------- sessions ---------- */

export const SESSION_HOURS = 12;
const IDLE_HOURS = 4;
const idOf = (token) => createHash("sha256").update(String(token)).digest("base64url"); // the database never holds a usable cookie

function openSession(user) {
  const token = randomBytes(32).toString("base64url");
  insert("sessions", { id: idOf(token), user_id: user.id, created: now(), seen: now(), expires: later(SESSION_HOURS * HOUR) });
  return token;
}
export function userOf(token) {
  if (!token) return null;
  const id = idOf(token);
  const user = get(`SELECT u.id, u.login, u.name, u.role, u.temporary_until, s.seen FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.id=? AND s.expires>? AND s.seen>? AND u.active=1`, id, now(), ago(IDLE_HOURS * HOUR));
  if (!user) return null;
  if (user.seen < ago(5 * MINUTE)) run("UPDATE sessions SET seen=? WHERE id=?", now(), id);
  const { seen, ...person } = user;
  return person;
}
export const closeSession = (token) => run("DELETE FROM sessions WHERE id=?", idOf(token));
const closeAll = (userId, exceptToken = "") => run("DELETE FROM sessions WHERE user_id=? AND id<>?", userId, idOf(exceptToken));
export const purgeSessions = () => {
  run("DELETE FROM sessions WHERE expires<? OR seen<?", now(), ago(IDLE_HOURS * HOUR));
  run("DELETE FROM sign_in_tries WHERE at<?", ago(24 * HOUR));
};

/* ---------- signing in ---------- */

const WINDOW = 15 * MINUTE;
/** Failed tries allowed in 15 minutes: for one account from one place, from one place, and for one account from everywhere. */
const TRIES = { both: 5, address: 20, login: 50 };

export async function signIn({ login, password }, address) {
  const name = text(login, 60).toLowerCase();
  const from = disguise(address);
  const count = (where, ...a) => get(`SELECT COUNT(*) n FROM sign_in_tries WHERE at>? AND ${where}`, ago(WINDOW), ...a).n;
  if (count("login=? AND address=?", name, from) >= TRIES.both || count("address=?", from) >= TRIES.address || count("login=?", name) >= TRIES.login) fail("too_many", 429);
  insert("sign_in_tries", { at: now(), login: name, address: from }); // written first, so many tries at once are all counted
  const user = get("SELECT * FROM users WHERE login=? AND active=1", name);
  const right = await matches(typeof password === "string" ? password.slice(0, 200) : "", user?.password || NOBODY);
  // Read again: the account may have been closed while the password was being checked.
  if (!right || !user || !get("SELECT id FROM users WHERE id=? AND active=1 AND password=?", user.id, user.password)) {
    if (user) logActivity(user.name, "sign_in_failed");
    fail("password", 401);
  }
  if (user.temporary_until && user.temporary_until < now()) fail("temporary_expired", 401);
  return transaction(() => {
    run("DELETE FROM sign_in_tries WHERE login=? AND address=?", name, from);
    update("users", user.id, { last_sign_in: now() });
    logActivity(user.name, "signed_in");
    return openSession(user);
  });
}

/** Ends every other session of this person. */
export async function changePassword(user, { current, next }, token) {
  const stored = get("SELECT password FROM users WHERE id=?", user.id).password;
  if (get("SELECT COUNT(*) n FROM sign_in_tries WHERE at>? AND login=?", ago(WINDOW), `password:${user.id}`).n >= TRIES.both) fail("too_many", 429);
  insert("sign_in_tries", { at: now(), login: `password:${user.id}`, address: "" });
  if (!(await matches(typeof current === "string" ? current.slice(0, 200) : "", stored))) fail("current_password", 400);
  checkPassword(next, user);
  if (next === current) fail("password_same");
  const password = await hashPassword(next);
  transaction(() => {
    if (!run("UPDATE users SET password=?, temporary_until=NULL WHERE id=? AND password=?", password, user.id, stored).changes) fail("not_active", 409);
    run("DELETE FROM sign_in_tries WHERE login=?", `password:${user.id}`);
    closeAll(user.id, token);
    logActivity(user.name, "password_changed");
  });
}

/* ---------- the owner manages people ---------- */

export const people = () => all("SELECT id, login, name, role, active, created, last_sign_in, temporary_until FROM users ORDER BY active DESC, name COLLATE NOCASE");
export const hasPeople = () => Boolean(get("SELECT id FROM users LIMIT 1"));
const person = (id) => get("SELECT * FROM users WHERE id=?", Number(id) || 0) || fail("not_found", 404);

function checkIdentity({ name, role }, id = 0) {
  const clean = { name: text(name, 60).replace(/^[[{\s]+/, ""), role };
  if (clean.name.length < 2) fail("invalid", 400, { field: "name" });
  if (typeof role !== "string" || !Object.hasOwn(ROLES, role)) fail("invalid", 400, { field: "role" });
  // The history names people, so two of them cannot share a name.
  if (all("SELECT id, name FROM users").some((u) => u.id !== id && u.name.toLowerCase() === clean.name.toLowerCase())) fail("name_used", 409, { field: "name" });
  return clean;
}
const temporary = async () => { const shown = temporaryPassword(); return { shown, row: { password: await hashPassword(shown), temporary_until: later(TEMPORARY_HOURS * HOUR) } }; };

/** Returns the temporary password. It is shown once and never stored in clear. */
export async function addPerson(input, author) {
  const login = text(input?.login, 60).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@+-]{2,59}$/.test(login)) fail("invalid", 400, { field: "login" });
  const { shown, row } = await temporary();
  transaction(() => {
    if (get("SELECT id FROM users WHERE login=?", login)) fail("login_used", 409, { field: "login" });
    const clean = checkIdentity(input);
    insert("users", { login, ...clean, ...row, created: now() });
    logActivity(author, "person_added", { name: clean.name, role: clean.role });
  });
  return shown;
}
export function changePerson(id, input, author) {
  transaction(() => {
    const u = person(id);
    const next = { ...checkIdentity(input, u.id), active: input.active ? 1 : 0 };
    if (u.role === "OWNER" && (next.role !== "OWNER" || !next.active) && !get("SELECT id FROM users WHERE role='OWNER' AND active=1 AND id<>?", u.id)) fail("last_owner", 409);
    update("users", u.id, next);
    if (next.role !== u.role || !next.active) closeAll(u.id);
    logActivity(author, "person_changed", { name: u.name, ...(next.name !== u.name && { renamed: next.name }), ...(next.role !== u.role && { role: next.role }), ...(next.active !== u.active && { active: next.active }) });
  });
}
export async function resetPassword(id, author) {
  const { name } = person(id);
  const { shown, row } = await temporary();
  transaction(() => {
    const u = person(id);
    update("users", u.id, row);
    closeAll(u.id);
    run("DELETE FROM sign_in_tries WHERE login IN (?,?)", u.login, `password:${u.id}`);
    logActivity(author, "password_reset", { name });
  });
  return shown;
}
export { ApiError };
