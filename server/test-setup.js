// Import this first in a test file: it points the server at a throw-away folder, so real data is never touched.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { addDays, todayInMorocco } from "../shared/stay.js";

export const folder = mkdtempSync(path.join(tmpdir(), "mirava-"));
Object.assign(process.env, { DATA_DIR: folder, DATA_KEY: "", SMTP_HOST: "", SITE_URL: "https://example.test", WAVE_API_KEY: "" });
process.on("exit", () => { try { rmSync(folder, { recursive: true, force: true }); } catch { /* Windows may still hold the file */ } });

export const day = (n) => addDays(todayInMorocco(), n);
/** For assert.throws: the error the page would receive. */
export const code = (c) => (e) => e.code === c;
/** A different person each time it is spread, because one person may only have a few requests waiting. */
let people = 0;
export const guest = { name: "Test Guest", get email() { return `guest${++people}@example.test`; }, get phone() { return "+2126" + (10000000 + people); }, terms: true, lang: "fr" };

export const PASSWORD = "correct horse battery";
let hash;
/** Signs in as a role, creating its account the first time. Returns the cookie to send. */
async function signInAs(post, role) {
  const [{ hashPassword }, { get, insert, now }] = await Promise.all([import("./accounts.js"), import("./db.js")]);
  const login = role.toLowerCase();
  hash ||= hashPassword(PASSWORD);
  const password = await hash;
  if (!get("SELECT id FROM users WHERE login=?", login)) insert("users", { login, name: `Test ${login}`, role, password, created: now() });
  return (await post("/api/admin/login", { login, password: PASSWORD })).headers.get("set-cookie").split(";")[0];
}

/** Starts the real web server on a free port. */
export async function serve() {
  const { createApp } = await import("./app.js");
  const server = await new Promise((r) => { const s = createApp().listen(0, "127.0.0.1", () => r(s)); });
  server.keepAliveTimeout = 6e4; // a busy computer may pause longer than the usual five seconds between two calls
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (method) => (url, body, headers = {}) => fetch(base + url, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { base, post: send("POST"), put: send("PUT"), get: (url, headers) => fetch(base + url, { headers }), as: (role) => signInAs(send("POST"), role), close: () => { server.closeAllConnections(); server.close(); } };
}
