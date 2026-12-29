// A day at the house: the team on a phone, the owner at a desk, and the guest who sees the result.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { button, day, hasStatus, openBooking, openBrowser, openHouse, openTab, PEOPLE, signIn, tooWide, visitor } from "./house.js";

let house, browser, dorm;
before(async () => {
  [house, browser] = await Promise.all([openHouse("first", { SMTP_HOST: "127.0.0.1", SMTP_PORT: "9", SMTP_USER: "x", SMTP_PASS: "x", SMTP_FROM: "house@example.test" }), openBrowser()]); // a mail server that never answers
  dorm = house.db.prepare("SELECT id FROM rooms WHERE kind='shared'").get().id;
});
after(async () => { await browser?.close(); await house?.close(); });

let n = 0;
const ask = async (name, from, more = {}) => {
  n += 1;
  const r = await house.api("/bookings", { arrival: day(from), departure: day(from + 4), guests: 2, profile: "international", roomId: dorm, name, email: `guest${n}@example.test`, phone: `+3361122${1000 + n}`, terms: true, lang: "en", ...more });
  assert.equal(r.status, 200, r.error);
  return { ...r, name };
};
const booking = (ref) => house.db.prepare("SELECT * FROM stays WHERE ref=?").get(ref);
const guestPage = async ({ ref, key }) => { const page = await visitor(browser, "phone"); await page.goto(`${house.url}/en/booking?ref=${ref}&key=${key}`); await page.waitForSelector("main h1"); return page; };

test("the back office stays closed without the right password", async () => {
  const page = await visitor(browser);
  await page.goto(house.url + "/admin");
  await page.fill("#login", PEOPLE.OWNER[0]);
  await page.fill("#pw", "not the password");
  await page.keyboard.press("Enter");
  await page.locator("[role=alert]").first().waitFor();
  assert.equal(await page.locator("aside nav li").count(), 0);
});

test("one stay on the team's phone: confirmed, changed, partly paid, arrived, left, bed cleaned", { timeout: 90000 }, async () => {
  const emma = await ask("Emma Clarke", 0);
  const page = await visitor(browser, "phone");
  await signIn(page, house.url, "STAFF");
  const fits = async (where) => assert.equal(await tooWide(page), 0, `too wide: ${where}`);
  await page.locator("main", { hasText: "Emma Clarke" }).waitFor(); // the request waits on the first screen
  assert.match(await page.innerText("main"), /Le serveur d’e-mail ne répond pas/); // and so does the breakdown of the mail
  await fits("today");

  await openBooking(page, emma);
  await button(page, "Confirmer la demande").click();
  await hasStatus(page, "Confirmée");
  await button(page, "Modifier le séjour").click();
  await page.fill("#ch-guests", "1");
  await button(page, "Enregistrer la modification").click();
  await button(page, "Modifier le séjour").waitFor();
  const { total } = booking(emma.ref);
  assert.equal(booking(emma.ref).guests, 1);

  await page.fill("#a-amount", "200");
  await button(page, "Noter le paiement").click();
  await page.locator("text=Payé en partie").first().waitFor();
  assert.deepEqual([booking(emma.ref).paid, booking(emma.ref).balance, booking(emma.ref).payment_status], [200, total - 200, "PARTIALLY_PAID"]);
  const mine = await guestPage(emma);
  const [paid, ...left] = (await mine.locator("aside dd").allInnerTexts()).map((x) => Number(x.replace(/\D/g, "")));
  assert.deepEqual([paid, left.reduce((a, b) => a + b)], [200, total - 200]); // the guest sees the same, with the deposit on its own line

  await button(page, "Enregistrer l’arrivée").click();
  await page.locator("dialog[open] button[type=submit]").click();
  await hasStatus(page, "Sur place");
  await fits("booking");
  await button(page, "Enregistrer le départ").click(); // earlier than planned, and not paid in full: the site asks
  await page.locator("dialog[open]").waitFor();
  await button(page, "Enregistrer le départ quand même").click();
  await hasStatus(page, "Partie");
  assert.equal(booking(emma.ref).status, "CHECKED_OUT");
  await openTab(page, "Ménage");
  await fits("cleaning");
  await button(page, "C’est propre").click();
  await page.waitForFunction(() => /\(0\)/.test(document.querySelector("main label").innerText));
  const steps = house.db.prepare("SELECT action, author FROM booking_events WHERE booking_id=? ORDER BY id").all(booking(emma.ref).id);
  assert.ok(steps.length >= 6 && steps.slice(1).every((e) => e.author === "karim staff"), JSON.stringify(steps));
  assert.deepEqual(page.wrong, []);
});

test("declining needs a reason the guest does not see; a guest who cancels frees the bed", async () => {
  const [marek, sofia] = [await ask("Marek Nowak", 30), await ask("Sofia Conti", 30)];
  const page = await visitor(browser);
  await signIn(page, house.url, "OWNER");
  await openBooking(page, marek);
  await button(page, "Refuser").click();
  assert.ok(await page.locator("dialog[open] button[type=submit]").isDisabled());
  await page.fill("#ask-reason", "Private reason");
  await page.locator("dialog[open] button[type=submit]").click();
  await hasStatus(page, "Refusée");
  const his = await guestPage(marek);
  assert.ok(!(await his.innerText("body")).includes("Private reason"));

  const hers = await guestPage(sofia);
  await hers.locator("main .no-print > button.link").click();
  await hers.fill("#cancel-why", "My flight moved");
  await hers.locator("dialog button.link").click();
  await page.waitForTimeout(300);
  await openBooking(page, sofia);
  await hasStatus(page, "Annulée");
  assert.ok((await page.innerText("main")).includes("My flight moved"));
  const free = (await house.api(`/availability?from=${day(30)}&to=${day(31)}`)).rooms.find((r) => r.id === dorm).nights[day(30)][0];
  assert.equal(free, 6);
});

test("a booking by phone, a payment above the total, and its correction", async () => {
  const page = await visitor(browser);
  await signIn(page, house.url, "OWNER");
  const ines = await ask("Ines Haddad", 60);
  await openBooking(page, ines);
  await button(page, "Confirmer la demande").click();
  await hasStatus(page, "Confirmée");
  const { total } = booking(ines.ref);
  await page.fill("#a-amount", String(total + 500));
  await button(page, "Noter le paiement").click();
  await page.locator("#a-adjustment").waitFor(); // more than is owed: only with a reason
  assert.equal(booking(ines.ref).paid, 0);
  await page.fill("#a-amount", String(total));
  await button(page, "Noter le paiement").click();
  await page.locator("text=Tout payé").first().waitFor();
  await button(page, "Corriger").first().click();
  await page.fill("dialog[open] input", "Typed on the wrong booking").catch(() => {});
  await page.locator("dialog[open] button[type=submit]").click();
  await page.locator("text=Rien reçu").first().waitFor();
  assert.deepEqual([booking(ines.ref).paid, house.db.prepare("SELECT COUNT(*) n FROM payments WHERE booking_id=?").get(booking(ines.ref).id).n], [0, 2]);
  assert.deepEqual(page.wrong, []);
});

test("each role sees its own menus, every menu opens, and nothing is wider than a phone", { timeout: 90000 }, async () => {
  for (const [role, menus] of [["STAFF", 6], ["OWNER", 16]]) {
    const page = await visitor(browser, "phone");
    await signIn(page, house.url, role);
    const names = await page.locator("aside nav li").allInnerTexts();
    assert.equal(names.length, menus, names.join());
    for (const name of names) {
      await page.locator("aside nav").getByText(name.trim(), { exact: true }).click();
      await page.locator("main h1").first().waitFor();
      await page.waitForTimeout(250);
      assert.equal(await tooWide(page), 0, `${role}, ${name}`);
    }
    assert.deepEqual(page.wrong, [], role);
    await page.context().close();
  }
});

test("the owner sees when backups stop, and can take one home", async () => {
  const page = await visitor(browser);
  await signIn(page, house.url, "OWNER");
  await openTab(page, "Réglages");
  await page.locator("text=Dernière :").waitFor();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByText("Télécharger une sauvegarde à jour").click()]);
  assert.match(file.suggestedFilename(), /^house-.*\.tar\.gz$/);
});
