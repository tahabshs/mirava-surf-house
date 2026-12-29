// What a hostile visitor would try against the built site: other people's files and bookings, false prices, text that runs as a script.
// The rules behind each defence have their own tests in server/security.test.js and server/accounts.test.js.
import assert from "node:assert/strict";
import net from "node:net";
import { after, before, test } from "node:test";
import { day, openBooking, openBrowser, openHouse, signIn, visitor } from "./house.js";

let house, browser, room;
before(async () => { [house, browser] = await Promise.all([openHouse(), openBrowser()]); room = house.db.prepare("SELECT id FROM rooms WHERE kind='shared'").get().id; });
after(async () => { await browser?.close(); await house?.close(); });

/** Sends the request exactly as written: fetch would tidy "../" away. */
const raw = (path, { method = "GET", head = "", body = "" } = {}) => new Promise((done, fail) => {
  let answer = "";
  const socket = net.connect(Number(new URL(house.url).port), "127.0.0.1", () => socket.write(`${method} ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n${head}\r\n${body}`));
  socket.on("data", (d) => { answer += d; }).on("close", () => done(answer)).on("error", (e) => (answer ? done(answer) : fail(e))).setTimeout(5000, () => socket.destroy());
});
const statusOf = (answer) => Number(answer.slice(9, 12));
let asked = 0;
/** Dates and contacts of their own, so that the limit of open requests does not answer first. */
const stay = (more = {}) => { asked += 1; return { arrival: day(60 + asked * 4), departure: day(64 + asked * 4), guests: 1, profile: "international", roomId: room, name: "Nora Vidal", email: `guest${asked}@example.test`, phone: `+3361122${1000 + asked}`, terms: true, lang: "en", ...more }; };

test("no address gives a file from outside the public folder, or leads to another site", async () => {
  const files = ["/../package.json", "/assets/../../package.json", "/assets/..%2f..%2fpackage.json", "/uploads/../mirava.db", "/uploads/..%2fmirava.db", "/uploads/%2e%2e/mirava.db", "/uploads/..%5cmirava.db", "/uploads//C:/Windows/win.ini", "/uploads/%00", "/calendar/..%2f..%2fmirava.db", "/.env", "/mirava.db", "/data.key", "/server/index.js", "/%E0%A4%A"];
  for (const path of files) { const answer = await raw(path); assert.ok([400, 404].includes(statusOf(answer)), path + answer.slice(0, 40)); assert.ok(!/SQLite format|"dependencies"/.test(answer), path); }
  for (const path of ["//evil.example/en", "/\\evil.example", "/ar//evil.example", "/%2f%2fevil.example"]) assert.ok(!/^location: *(https?:)?[/\\]{2}/im.test(await raw(path)), path);
  assert.ok(!/evil\.example/.test(await raw("/en", { head: "X-Forwarded-Host: evil.example\r\n" })));
});

test("a request cannot choose its price, its status or somebody else's booking", async () => {
  const made = await house.api("/bookings", stay({ status: "CONFIRMED", total: 1, deposit: 0, units: 0, test: 0, hold_until: "2099-01-01", token: "mine", ref: "MINE", staff_note: "x" }));
  const row = house.db.prepare("SELECT * FROM bookings WHERE ref=?").get(made.ref);
  assert.deepEqual([row.status, row.units, row.test, row.staff_note], ["REQUESTED", 1, 1, ""]);
  assert.ok(row.total > 1 && row.token !== "mine" && row.hold_until < "2099");
  assert.equal((await house.api("/bookings", stay({ expected: 1 }))).status, 409);

  const other = await house.api("/bookings", stay());
  for (const key of ["", "undefined", "%", made.key, other.key.slice(0, -1), other.key.toLowerCase()]) assert.equal((await house.api(`/bookings/${other.ref}?key=${encodeURIComponent(key)}`)).status, 404, key);
  assert.equal((await house.api(`/bookings/${other.ref}?key[]=${other.key}&key[]=x`)).status, 404);
  assert.ok(!/staff_note|asked_from|guest_id|token/.test(JSON.stringify(await house.api(`/bookings/${other.ref}?key=${other.key}`))));
  assert.ok(!/smtp|password|token|feed/i.test(JSON.stringify(await house.api("/site"))));
});

test("odd, huge and malformed requests are refused without an error of the server", async () => {
  for (const [name, value] of Object.entries({ guests: "1; DROP TABLE bookings", roomId: "1 OR 1=1", arrival: "2027-02-30", departure: { $gt: "" }, email: "x@y.test\r\nBcc: all@evil.example", promo: "' OR '1'='1" })) assert.equal((await house.api("/bookings", stay({ [name]: value }))).status, 400, name);
  for (const guests of [-1, 0, 0.5, 1e9, null, "1e3"]) assert.equal((await house.api("/quote", stay({ guests }))).status, 400, String(guests));
  const json = "Content-Type: application/json\r\n";
  assert.equal(statusOf(await raw("/api/quote", { method: "POST", head: `${json}Content-Length: 100\r\nTransfer-Encoding: chunked\r\n`, body: "0\r\n\r\nGET /admin HTTP/1.1\r\n\r\n" })), 400);
  assert.equal(statusOf(await raw("/en", { head: `X: ${"a".repeat(20000)}\r\n` })), 431);
  const send = (body) => fetch(house.url + "/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  assert.equal((await send(`{"a":"${"x".repeat(600000)}"}`)).status, 413);
  assert.equal((await send(`{"a":${"[".repeat(1e5)}${"]".repeat(1e5)}}`)).status, 400);
  assert.deepEqual(await house.api("/health"), { status: 200, ok: true });
});

test("what a guest types never runs: in pages, the back office, e-mails and spreadsheets", async () => {
  for (const path of ["/en/%3Cscript%3Ealert(1)%3C/script%3E", "/en?x=%22%3E%3Cscript%3Ealert(1)%3C/script%3E"]) assert.ok(!/<script>alert/.test(await (await fetch(house.url + path)).text()), path);
  const evil = `<img src=x onerror="window.hit=1">`;
  const trap = await house.api("/bookings", stay({ name: `Eve ${evil}`, notes: `${evil}<script>window.hit=1</script>` }));
  await house.api("/bookings", stay({ name: `=HYPERLINK("http://evil.example","x")` }));
  await house.api("/message", { subject: evil, email: "eve@example.test", fields: { [evil]: evil, link: "javascript:window.hit=1" } });
  const page = await visitor(browser);
  await signIn(page, house.url, "OWNER");
  /** The content policy would stop the script anyway, so look for the element itself, inside the e-mail previews too. */
  const planted = async () => { for (const frame of page.frames()) assert.equal(await frame.locator('img[src="x"]').count(), 0); };
  await openBooking(page, { ref: trap.ref, name: "Eve" });
  await planted();
  const tabs = page.locator("aside nav li button");
  for (let i = 0; i < (await tabs.count()); i++) { await tabs.nth(i).click(); await page.locator("main h1").first().waitFor(); await page.waitForLoadState("networkidle"); await planted(); }
  assert.deepEqual([await page.evaluate(() => window.hit), page.wrong], [undefined, []]);
  const mails = house.db.prepare("SELECT * FROM outbox").all().map((m) => JSON.stringify(m));
  assert.ok(mails.some((m) => m.includes("Eve")) && mails.every((m) => !/<img src=x|<script>window/.test(m)));
  const sheet = await page.evaluate(async () => (await fetch("/api/admin/export/bookings.csv")).text());
  assert.ok(sheet.includes("HYPERLINK") && !/(^|[;"\n])=HYPER/.test(sheet));
});
