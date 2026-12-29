// Import this first in a test file: it points the server at a throw-away folder, so real data is never touched.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { addDays, todayInMorocco } from "../shared/stay.js";

export const folder = mkdtempSync(path.join(tmpdir(), "mirava-"));
Object.assign(process.env, { DATA_DIR: folder, ADMIN_PASSWORD: "test-password", SMTP_HOST: "", SITE_URL: "https://example.test", WAVE_API_KEY: "" });
process.on("exit", () => { try { rmSync(folder, { recursive: true, force: true }); } catch { /* Windows may still hold the file */ } });

export const day = (n) => addDays(todayInMorocco(), n);
/** For assert.throws: the error the page would receive. */
export const code = (c) => (e) => e.code === c;
export const guest = { name: "Test Guest", email: "guest@example.test", phone: "+212600000000", terms: true, lang: "fr" };

/** Starts the real web server on a free port. */
export async function serve() {
  const { createApp } = await import("./app.js");
  const server = await new Promise((r) => { const s = createApp().listen(0, () => r(s)); });
  const base = `http://localhost:${server.address().port}`;
  const send = (method) => (url, body, headers = {}) => fetch(base + url, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { base, post: send("POST"), put: send("PUT"), close: () => { server.closeAllConnections(); server.close(); } };
}
