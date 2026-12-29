// What a guest does, from the calendar to the answer, with the things that go wrong on the way.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { day, openBrowser, openHouse, tooWide, visitor } from "./house.js";
import { pages as originals } from "../../src/i18n/pages.js";

let house, browser;
before(async () => { [house, browser] = await Promise.all([openHouse(), openBrowser()]); });
after(async () => { await browser?.close(); await house?.close(); });

/** Turns the calendar until the day is there, then picks it. */
async function pick(page, date) {
  const cell = page.locator(`[data-day="${date}"]`);
  for (let i = 0; i < 12 && !(await cell.count()); i++) await page.locator("form button:has(svg.lucide-chevron-right)").click();
  await cell.click();
}
const send = (page) => page.locator("form button[type=submit]");
const notice = (page, text) => page.locator("form [role=alert]", { hasText: text }).first().waitFor();
const details = async (page, name, email, phone) => {
  await page.fill("#b-name", name);
  await page.fill("#b-email", email);
  await page.fill("#b-phone", phone);
  await page.check("input[name=terms]");
};

describe("a request, in every language and on both sizes", { concurrency: 3 }, () => {
  let at = 10;
  for (const lang of ["en", "fr", "ar"]) for (const size of ["desktop", "phone"]) {
    const start = (at += 12);
    test(`${lang}, ${size}`, async () => {
      const t = originals[lang].book;
      const page = await visitor(browser, size);
      const fits = async (where) => assert.equal(await tooWide(page), 0, `too wide: ${where}`);

      let down = true;
      await page.route("**/api/availability**", (r) => (down ? r.abort() : r.continue()));
      await page.goto(`${house.url}/${lang}/book`);
      const again = page.locator("form [role=status]", { hasText: t.dates.error }).locator("button");
      await again.waitFor();
      down = false;
      await again.click();
      await page.waitForSelector("[data-day]");

      await send(page).click();
      await notice(page, t.dates.pickArrival);
      assert.ok(await page.evaluate(() => Boolean(document.activeElement?.dataset.day)), "the cursor is in the calendar");
      await pick(page, day(start));
      await send(page).click();
      await notice(page, t.dates.pickDeparture);
      await pick(page, day(start + 4));
      await fits("dates");
      const steps = page.locator("form [role=group] button");
      await steps.first().click(); // one guest fewer, then one more: the dates stay
      await steps.nth(1).click();

      await send(page).click();
      await page.waitForSelector(".door-card");
      await send(page).click();
      await notice(page, t.errors.room);
      await fits("rooms");
      let noPrice = true;
      await page.route("**/api/quote", (r) => (noPrice ? r.abort() : r.continue()));
      await page.locator(".door-card:enabled").first().click();
      await notice(page, t.errors.network);
      noPrice = false;
      await page.locator("form [role=alert] button").click();
      await page.locator("form bdi.display:visible").first().waitFor();

      await send(page).click();
      await page.locator("section li button[aria-pressed]").first().click();
      await fits("days");
      await send(page).click();
      await page.waitForSelector("#b-name");
      await send(page).click();
      await page.locator("form", { hasText: t.errors.name }).waitFor();
      assert.ok((await page.innerText("form")).includes(t.errors.terms));
      assert.equal(await page.evaluate(() => document.activeElement.id), "b-name");
      await details(page, "Léa Martin", `lea.${lang}.${size}@example.test`, `+33 6 11 22 ${start} 00`);
      await fits("details");
      assert.equal(await page.locator("form .ticket-tear:visible").count(), 1, "the stay is shown before sending");

      // The request arrives, its answer does not: sent again, it is still one request.
      let lost = true;
      await page.route("**/api/bookings", async (r) => { if (!lost) return r.continue(); lost = false; await r.fetch(); return r.abort(); });
      await send(page).click();
      await notice(page, t.errors.network);
      await send(page).click();
      await page.waitForURL(/booking\?ref=/);
      await page.locator("main h1", { hasText: originals[lang].booking.h.requested }).waitFor();
      await fits("answer");
      const { ref, key } = Object.fromEntries(new URL(page.url()).searchParams);
      const stored = await house.api(`/bookings/${ref}?key=${key}`);
      assert.deepEqual([stored.status, stored.arrival, stored.departure, stored.guests], ["REQUESTED", day(start), day(start + 4), 2]);
      assert.equal(house.db.prepare("SELECT COUNT(*) n FROM bookings WHERE arrival=?").get(day(start)).n, 1);
      const shown = (await page.locator("aside").innerText()).replace(/\D/g, "");
      assert.ok(shown.includes(String(stored.total)), "the price on screen is the price stored");

      await page.locator("main .no-print > button.link").click();
      await page.locator("dialog button.link").click();
      await page.locator("main h1", { hasText: originals[lang].booking.h.cancelled }).waitFor();
      assert.equal((await house.api(`/bookings/${ref}?key=${key}`)).status, "CANCELLED");
      assert.deepEqual(page.wrong, []);
      await page.context().close();
    });
  }
});

const t = originals.en.book;
/** Goes to the last step for four guests in private rooms, which takes both of them. */
async function readyForBothRooms(name, start) {
  const page = await visitor(browser);
  await page.goto(`${house.url}/en/book`);
  await page.waitForSelector("[data-day]");
  for (let i = 0; i < 2; i++) await page.locator("form [role=group] button").nth(1).click();
  await pick(page, day(start));
  await pick(page, day(start + 4));
  await send(page).click();
  await page.locator(".door-card", { hasText: "Private" }).click();
  await page.locator("form bdi.display:visible").first().waitFor();
  await send(page).click();
  await page.waitForSelector("section li button[aria-pressed]");
  await send(page).click();
  await page.waitForSelector("#b-name");
  await details(page, name, `${name.toLowerCase()}@example.test`, `+4479${start}0${name.length}111`);
  return page;
}

test("two guests ask for the same rooms at the same moment: one gets them, the other is told and chooses again", async () => {
  const [anna, bo] = await Promise.all([readyForBothRooms("Anna", 100), readyForBothRooms("Bo", 100)]);
  await Promise.all([send(anna).click(), send(bo).click()]);
  const outcome = (page) => Promise.any([page.waitForURL(/booking\?ref=/).then(() => "got them"), page.locator(".door-card:disabled", { hasText: t.bed.full }).waitFor().then(() => "chooses again")]);
  const results = await Promise.all([outcome(anna), outcome(bo)]);
  assert.deepEqual([...results].sort(), ["chooses again", "got them"]);
  await notice(results[0] === "got them" ? bo : anna, t.errors.unavailable);
  assert.equal(house.db.prepare("SELECT COUNT(*) n FROM bookings WHERE arrival=?").get(day(100)).n, 1);
});

test("a request nobody answered ends by itself, says so, and frees its place", async () => {
  const room = house.db.prepare("SELECT id FROM rooms WHERE kind='private'").get().id;
  const { ref, key } = await house.api("/bookings", { arrival: day(120), departure: day(124), guests: 4, profile: "international", roomId: room, name: "Late Answer", email: "late@example.test", phone: "+33611223344", terms: true, lang: "en" });
  const left = async () => (await house.api(`/availability?from=${day(120)}&to=${day(121)}`)).rooms.find((r) => r.id === room).nights[day(120)][0];
  assert.equal(await left(), 0);
  house.db.prepare("UPDATE bookings SET hold_until=? WHERE ref=?").run(new Date(Date.now() - 1000).toISOString(), ref);
  const page = await visitor(browser);
  await page.goto(`${house.url}/en/booking?ref=${ref}&key=${key}`);
  await page.locator("main h1", { hasText: originals.en.booking.h.expired }).waitFor();
  assert.equal(await left(), 2);
});

test("identity details: no form until the house opens it, then sealed as soon as they are sent", async () => {
  const room = house.db.prepare("SELECT id FROM rooms WHERE kind='shared'").get().id;
  const { ref, key } = await house.api("/bookings", { arrival: day(180), departure: day(184), guests: 1, profile: "international", roomId: room, name: "Nora Vidal", email: "nora@example.test", phone: "+33611223355", terms: true, lang: "en" });
  house.db.prepare("UPDATE bookings SET status='CONFIRMED', hold_until=NULL WHERE ref=?").run(ref);
  const page = await visitor(browser, "phone");
  const c = originals.en.booking.checkin;
  const open = async () => { await page.goto(`${house.url}/en/booking?ref=${ref}&key=${key}`); await page.locator("main h1", { hasText: originals.en.booking.h.confirmed }).waitFor(); };
  await open();
  assert.equal(await page.locator("#c-0-documentNumber").count(), 0);
  assert.deepEqual(await house.api(`/bookings/${ref}/checkin`, { key, guests: [{ name: "Nora Vidal", birth: "1990-01-01", nationality: "France", documentNumber: "X1" }] }), { status: 409, error: "closed" });

  house.db.prepare("INSERT INTO settings (key, value) VALUES ('onlineCheckin', 'true')").run();
  await open();
  await page.getByRole("button", { name: c.send }).click();
  await page.locator("[role=alert]", { hasText: c.error }).waitFor();
  for (const [k, v] of Object.entries({ birth: "1990-01-01", nationality: "France", documentNumber: "19XY55501" })) await page.fill("#c-0-" + k, v);
  await page.getByRole("button", { name: c.send }).click();
  await page.locator("[role=status]", { hasText: c.done }).waitFor();
  assert.ok(!house.db.prepare("SELECT data FROM checkins").get().data.includes("19XY55501"));
  assert.equal(await tooWide(page), 0);
});

test("while the database does not answer, the guest is told and nothing is lost", { timeout: 60000 }, async () => {
  const page = await readyForBothRooms("Database", 140);
  house.db.exec("BEGIN EXCLUSIVE"); // as if the disk were stuck
  try {
    await send(page).click();
    await notice(page, t.errors.server);
  } finally { house.db.exec("ROLLBACK"); }
  assert.equal(await page.inputValue("#b-name"), "Database");
  await send(page).click();
  await page.waitForURL(/booking\?ref=/);
  assert.equal(house.db.prepare("SELECT COUNT(*) n FROM bookings WHERE arrival=?").get(day(140)).n, 1);
  assert.ok(!/database@example\.test/.test(house.log()), "the log names nobody");
});

test("a season with nothing free: the calendar shows the way to the next free date", async () => {
  const text = t.dates.goFree.replace("{date}", "").trim();
  const full = house.db.prepare("INSERT INTO blocks (room_id, start, end, units) SELECT id, ?, ?, units FROM rooms RETURNING id").all(day(200), day(330));
  const page = await visitor(browser, "phone");
  await page.goto(`${house.url}/en/book`);
  await page.waitForSelector("[data-day]");
  for (let i = 0; i < 8 && !(await page.locator("form", { hasText: t.dates.noneHere }).count()); i++) await page.locator("form button:has(svg.lucide-chevron-right)").click();
  await page.locator("form button", { hasText: text }).click();
  await page.locator('[data-day]:not([aria-disabled="true"])').first().waitFor();
  for (const { id } of full) house.db.prepare("DELETE FROM blocks WHERE id=?").run(id);
});

test("the home page on low phones: the board has its own place, and a phone held sideways gets the calm page", { timeout: 120000 }, async (t) => {
  const page = await visitor(browser, "phone");
  const scenes = page.locator("#boards .scene");
  /** The place kept for the 3D board, between the title and the words below it. */
  const place = () => page.evaluate(() => {
    const box = (q) => { const r = document.querySelector("#boards " + q).getBoundingClientRect(); return [r.top, r.bottom]; };
    const [title, room, words] = [box("h2"), box("[data-board-room]"), box("[data-board-room] ~ div:last-child")];
    return { height: room[1] - room[0], clear: room[0] >= title[1] && room[1] <= words[0] };
  });
  await page.goto(house.url + "/en");
  await page.waitForFunction(() => document.documentElement.classList.contains("gl-ready") || sessionStorage.getItem("house-no-3d"), null, { timeout: 30000 });
  if (!(await scenes.count())) return t.skip("no 3D on this computer");
  for (const lang of ["en", "fr", "ar"]) for (const [width, height] of [[360, 640], [390, 664], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${house.url}/${lang}`);
    await scenes.waitFor();
    const { height: free, clear } = await place();
    assert.ok(clear && free >= 110, `${lang} ${width}×${height}: ${Math.round(free)}`);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await scenes.waitFor({ state: "detached" });
  assert.equal(await tooWide(page), 0);
  assert.ok(await page.locator("#home h1").isVisible());
  await page.setViewportSize({ width: 390, height: 664 });
  await scenes.waitFor();
  await page.waitForFunction(() => document.documentElement.classList.contains("gl-ready"));
  assert.deepEqual(page.wrong, []);
});
