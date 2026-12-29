// A throwaway house for one test file: its own folder, server and accounts. Real data is never touched.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium, firefox, webkit } from "playwright-core";
import { addDays, todayHere } from "../../shared/stay.js";

export const day = (n) => addDays(todayHere(), n);
export const PEOPLE = { OWNER: ["amina", "green ladder window"], STAFF: ["karim", "quiet paper mountain"] };
const NODE = [process.execPath, "--disable-warning=ExperimentalWarning"];
/** Nothing from this computer's own .env may reach the throwaway house. */
const CLEAN = { HOST: "127.0.0.1", DATA_KEY: "", SITE_URL: "", SMTP_HOST: "", WAVE_API_KEY: "", TRUST_PROXY: "1", BACKUP_COPY_DIR: "", BACKUP_DAYS: "" };

/** Every visitor comes from an address of their own, as in real life: the site limits what one address may ask for. */
let visitors = 0;
const ownAddress = () => { visitors += 1; return { "X-Forwarded-For": `10.${process.pid % 250}.${visitors >> 8}.${visitors & 255}` }; };

/** `kind` is "first" (starting settings) or "second" (an invented house, see seed.js). */
export async function openHouse(kind = "first", more = {}) {
  if (!existsSync("dist/index.html")) throw new Error("Build the site first: npm run build");
  const data = mkdtempSync(path.join(tmpdir(), "house-test-"));
  const port = 20000 + Math.floor(Math.random() * 30000);
  const env = { ...process.env, ...CLEAN, ...more, DATA_DIR: data, PORT: String(port) };
  execFileSync(NODE[0], [NODE[1], "tests/browser/seed.js", kind, JSON.stringify(PEOPLE)], { env, stdio: "inherit" });
  const server = spawn(NODE[0], [NODE[1], "server/index.js"], { env });
  let log = "";
  for (const out of [server.stdout, server.stderr]) out.on("data", (d) => { log += d; });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200 && !/is running on/.test(log); i++) await new Promise((r) => setTimeout(r, 50));
  if (!/is running on/.test(log)) throw new Error("The house did not open:\n" + log);
  const db = new DatabaseSync(path.join(data, "mirava.db"));
  db.exec("PRAGMA busy_timeout = 4000");
  return {
    url, db,
    api: async (address, body) => { const r = await fetch(url + "/api" + address, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...ownAddress() }, body: body && JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; },
    log: () => log,
    close: async () => { db.close(); const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; try { rmSync(data, { recursive: true, force: true }); } catch { /* Windows may still hold a file */ } },
  };
}

/** BROWSER_ENGINE=webkit (what iPhones use) or firefox, after: npx playwright-core install webkit firefox */
const ENGINE = { webkit, firefox }[process.env.BROWSER_ENGINE];

/** Chrome, else Edge, else the browser installed by: npx playwright-core install chromium */
export async function openBrowser() {
  if (ENGINE) return ENGINE.launch();
  for (const channel of [process.env.BROWSER_CHANNEL, "chrome", "msedge", undefined]) {
    try { return await chromium.launch({ channel }); } catch { /* not on this computer */ }
  }
  throw new Error("No browser found. Install one with: npx playwright-core install chromium");
}

const SIZES = { desktop: { viewport: { width: 1360, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
/** A visitor with their own cookies. `page.wrong` collects the errors of the page itself. */
export async function visitor(browser, size = "desktop", more = {}) {
  const page = await (await browser.newContext({ ...SIZES[size], ...(ENGINE === firefox && { isMobile: undefined }), extraHTTPHeaders: ownAddress(), ...more })).newPage();
  page.setDefaultTimeout(12000);
  page.wrong = [];
  page.on("pageerror", (e) => page.wrong.push(e.message));
  return page;
}
export const tooWide = (page) => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth - 1));

/* ---------- back office ---------- */
export async function signIn(page, url, role) {
  const [login, password] = PEOPLE[role];
  await page.goto(url + "/admin");
  await page.fill("#login", login);
  await page.fill("#pw", password);
  await page.keyboard.press("Enter");
  await page.waitForSelector("aside nav li");
}
export const button = (page, name) => page.getByRole("button", { name, exact: true });
export async function openTab(page, name) {
  await page.locator("aside nav").getByText(name, { exact: true }).click();
  await page.locator("main h1", { hasText: name }).waitFor();
}
export async function openBooking(page, { ref, name }) {
  await openTab(page, "Réservations");
  await page.fill("main input[type=search]", ref);
  await page.locator("main table button:visible, main li button:visible").filter({ hasText: name }).first().click();
  await page.locator("main", { hasText: ref }).locator("h2").first().waitFor();
}
export const hasStatus = (page, text) => page.locator("main section").first().getByText(text, { exact: true }).first().waitFor();
