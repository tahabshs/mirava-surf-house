// The site sold to another house: every page, in every language, speaks only of that one.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { button, openBrowser, openHouse, openTab, signIn, tooWide, visitor } from "./house.js";
import { PAGES } from "../../shared/pages.js";

const FIRST = /mirava|tamraght|agadir|aourir|taghazout|tisaliouine|ميرافا|تمراغت|أكادير|أورير|تغازوت|تيسالويين/i;
let house, browser;
before(async () => { [house, browser] = await Promise.all([openHouse("second"), openBrowser()]); });
after(async () => { await browser?.close(); await house?.close(); });

describe("no page names the first house, asks Google, or is too wide", { concurrency: 3 }, () => {
  for (const [lang, size] of [["en", "desktop"], ["fr", "phone"], ["ar", "phone"]])
    test(`${lang}, ${size}`, { timeout: 120000 }, async () => {
      const page = await visitor(browser, size, { reducedMotion: "reduce" });
      const outside = [];
      page.on("request", (r) => { if (!r.url().startsWith(house.url) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
      for (const name of [...Object.keys(PAGES), "no-such-page"]) {
        await page.goto(`${house.url}/${lang}/${name}`.replace(/\/$/, ""));
        await page.waitForSelector("main");
        await page.waitForTimeout(400);
        const html = await page.evaluate(() => document.documentElement.outerHTML);
        assert.equal(html.match(FIRST)?.[0], undefined, name);
        assert.equal((await page.evaluate(() => document.body.innerText + document.title)).match(/\{\w+\}/)?.[0], undefined, name);
        assert.equal(await tooWide(page), 0, name);
      }
      assert.deepEqual([outside, page.wrong], [[], []]);
      await page.goto(`${house.url}/${lang}/info`);
      await page.locator('main svg[viewBox="0 0 800 460"] ~ div button').first().click(); // the map, only when asked for
      assert.match(await page.locator("iframe").getAttribute("src"), /^https:\/\/www\.google\.com\//);
    });
});

test("the owner turns it into a third house from the settings", async () => {
  const page = await visitor(browser);
  await signIn(page, house.url, "OWNER");
  await openTab(page, "Réglages");
  await page.fill("#a-latitude", "300");
  await button(page, "Enregistrer").last().click();
  await page.waitForFunction(() => document.querySelector("#a-latitude").className.includes("border-clay")); // refused, and shown where
  await page.fill("#a-latitude", "30.84");
  await page.fill("#a-longitude", "-9.82");
  for (const [lang, name] of [["fr", "Casa Brisa"], ["en", "Casa Brisa"], ["ar", "دار النسيم"]]) for (const label of ["Nom court, dans les phrases", "Nom complet"]) await page.fill(`[aria-label="${label} ${lang}"]`, name);
  await page.locator("fieldset label", { hasText: "Arabe" }).locator("input").uncheck();
  await button(page, "Enregistrer").last().click();
  await page.locator("[role=status]", { hasText: "Enregistré" }).last().waitFor();
  assert.match(await (await fetch(house.url + "/en")).text(), /<title>Casa Brisa/);
  const closed = await fetch(house.url + "/ar/rooms", { redirect: "manual" });
  assert.deepEqual([closed.status, closed.headers.get("location")], [302, "/en/rooms"]);
  assert.deepEqual(page.wrong, []);
});
