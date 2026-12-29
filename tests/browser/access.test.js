// What a machine can check of accessibility (WCAG 2.2 AA) on every page and every screen of the back office.
// It does not replace trying the site with a keyboard and a screen reader.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { button, day, openBrowser, openHouse, signIn, visitor } from "./house.js";
import { pages as originals } from "../../src/i18n/pages.js";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
let house, browser;
before(async () => { [house, browser] = await Promise.all([openHouse(), openBrowser()]); });
after(async () => { await browser?.close(); await house?.close(); });

async function faults(page) {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] });
    return violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0].target} ${v.nodes[0].failureSummary.split("\n")[1] || ""}`);
  });
}

for (const [lang, size] of [["en", "desktop"], ["fr", "phone"], ["ar", "phone"]]) test(`public pages: ${lang}, ${size}`, { timeout: 150000 }, async () => {
  const room = house.db.prepare("SELECT id FROM rooms WHERE kind='shared'").get().id;
  const { ref, key } = await house.api("/bookings", { arrival: day(40), departure: day(45), guests: 1, profile: "international", roomId: room, name: "Nora Vidal", email: "nora@example.test", phone: "+33611223355", terms: true, lang });
  const map = await (await fetch(house.url + "/sitemap.xml")).text();
  const paths = [...new Set([...map.matchAll(new RegExp(`<loc>https?://[^/]+(/${lang}(?:/[^<]*)?)</loc>`, "g"))].map((m) => m[1]))];
  assert.ok(paths.length > 10, `${paths.length} pages`);
  const found = {};
  const page = await visitor(browser, size, { reducedMotion: "reduce" });
  for (const path of [...paths, `/${lang}/booking?ref=${ref}&key=${key}`]) {
    await page.goto(house.url + path, { waitUntil: "networkidle" });
    await page.locator("main h1").first().waitFor();
    const list = await faults(page);
    if (list.length) found[path.split("?")[0]] = list;
  }
  assert.deepEqual(found, {});
});

test("the calendar says the day, the price and what is chosen", async () => {
  const page = await visitor(browser);
  await page.goto(house.url + "/en/book");
  const cell = page.locator(`[data-day="${day(3)}"]`);
  await cell.waitFor();
  const said = async () => (await page.getByRole("button", { name: new RegExp(`^\\w+,? ${Number(day(3).slice(8))} \\w+`) }).evaluateAll((all) => all.map((b) => b.textContent))).join("|");
  assert.match(await said(), /from .*\d/);
  await cell.click();
  assert.equal(await cell.getAttribute("aria-pressed"), "true");
  assert.ok((await cell.innerText()).includes(originals.en.book.dates.arrival));
});

test("every screen of the back office", { timeout: 150000 }, async () => {
  const page = await visitor(browser);
  await page.goto(house.url + "/admin");
  await page.waitForSelector("#login");
  const found = {};
  const look = async (where) => { await page.waitForTimeout(350); const list = await faults(page); if (list.length) found[where] = list; };
  await look("sign in");
  await signIn(page, house.url, "OWNER");
  const tabs = page.locator("aside nav li button");
  assert.ok((await tabs.count()) > 12);
  for (let i = 0; i < (await tabs.count()); i++) { await tabs.nth(i).click(); await page.locator("main h1").first().waitFor(); await look(await tabs.nth(i).innerText()); }
  await tabs.nth(1).click();
  await button(page, "Nouvelle réservation").click();
  await look("new booking");
  await tabs.nth(1).click();
  await page.locator("main table button:visible, main li button:visible").filter({ hasText: "Nora Vidal" }).first().click();
  await look("one booking");
  assert.deepEqual(found, {});
});
