import assert from "node:assert/strict";
import { existsSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";
import { gzipSync } from "node:zlib";
import { code, day, folder, guest, serve } from "./test-setup.js";

const { all, get, insert, run, saveSetting } = await import("./db.js");
const { createBooking } = await import("./bookings.js");
const { rejectBooking } = await import("./lifecycle.js");
const { syncFeeds } = await import("./ical.js");
const { checkLink, isPublicAddress, readOutside } = await import("./outside.js");
const { visitorOf } = await import("./limits.js");
const { purgePhotos } = await import("./admin.js");
const { createApp } = await import("./app.js");

const [dorm, double] = all("SELECT * FROM rooms ORDER BY id");
let web, cookie;
before(async () => { web = await serve(); cookie = await web.as("OWNER"); });
after(() => web.close());

test("only addresses on the open internet count as public", () => {
  const closed = ["127.0.0.1", "127.9.9.9", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "100.100.100.200", "192.0.0.192", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fe80::1", "fd00:ec2::254", "fc00::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "64:ff9b::7f00:1", "64:ff9b::a9fe:a9fe", "2002:7f00:1::", "2001:0:1::1", "2001:db8::1", "localhost", "", "1.2.3"];
  for (const ip of closed) assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ["8.8.8.8", "151.101.1.1", "172.32.0.1", "100.128.0.1", "2606:4700::1111", "2a03:2880::1"]) assert.equal(isPublicAddress(ip), true, ip);
});

test("links that cannot be a platform's calendar are refused when typed", async () => {
  const bad = ["http://example.com/a.ics", "ftp://example.com", "file:///etc/passwd", "https://user:pw@example.com/a.ics", "https://example.com:8443/a.ics", "https://127.0.0.1/", "https://2130706433/", "https://0x7f.1/", "https://[::1]/", "https://[::ffff:a9fe:a9fe]/", "https://169.254.169.254/latest/meta-data", "javascript:alert(1)", "nothing"];
  for (const url of bad) {
    assert.throws(() => checkLink(url), (e) => ["bad_link", "private_address"].includes(e.code), url);
    assert.equal((await web.post("/api/admin/feeds", { room_id: dorm.id, channel: "Airbnb", url, units: 1 }, { cookie })).status, 400, url);
  }
  assert.ok(checkLink("https://www.airbnb.com/calendar/ical/1.ics?s=abc"));
});

/** A small web server standing in for the internet, reached by names that a pretend directory resolves. */
async function pretend(handler) {
  const server = await new Promise((r) => { const s = http.createServer(handler).listen(0, "127.0.0.1", () => r(s)); });
  const { port } = server.address();
  const asked = [];
  const names = { "good.test": ["127.0.0.1"], "inside.test": ["10.0.0.5"], "mixed.test": ["127.0.0.1", "169.254.169.254"], "metadata.test": ["169.254.169.254"] };
  const options = {
    resolve: async (host) => { asked.push(host); return (names[host] || []).map((address) => ({ address, family: 4 })); },
    request: (url, o, done) => http.request({ ...o, host: url.hostname, path: url.pathname, port }, done),
    isAllowed: (a) => a === "127.0.0.1", // stands in for a public address
  };
  return { read: (url, x) => readOutside(url, { ...options, ...x }), asked, close: () => { server.closeAllConnections(); server.close(); } };
}

test("calendar downloads: private names, redirects, size and time are all checked", async () => {
  let reached = 0;
  const net = await pretend((req, res) => {
    reached++;
    const to = { "/in": "https://inside.test/x", "/meta": "https://169.254.169.254/latest", "/plain": "http://good.test/ok", "/file": "file:///etc/passwd", "/name": "https://metadata.test/", "/once": "/ok", "/loop": "/loop" }[req.url];
    if (to) return res.writeHead(302, { Location: to }).end();
    if (req.url === "/ok") return res.end("BEGIN:VCALENDAR");
    if (req.url === "/zip") return res.writeHead(200, { "Content-Encoding": "gzip" }).end(gzipSync("BEGIN:VCALENDAR"));
    if (req.url === "/bomb") return res.writeHead(200, { "Content-Encoding": "gzip" }).end(gzipSync(Buffer.alloc(3e6)));
    if (req.url === "/big") { const send = () => { while (!res.destroyed && res.write(Buffer.alloc(65536))); }; res.on("drain", send); return send(); }
    if (req.url === "/slow") return undefined; // never answers
    return res.writeHead(404).end();
  });
  const fails = (url, expected, x) => assert.rejects(net.read(url, x), code(expected), `${url} should give ${expected}`);
  for (const page of ["ok", "once", "zip"]) assert.equal(await net.read("https://good.test/" + page), "BEGIN:VCALENDAR", page);
  const before = reached;
  await fails("https://inside.test/ok", "private_address");
  await fails("https://mixed.test/ok", "private_address"); // one bad address is enough
  await fails("https://nowhere.test/ok", "unreachable");
  assert.equal(reached, before, "a refused name was contacted");
  await fails("https://good.test/in", "private_address");
  await fails("https://good.test/meta", "private_address");
  await fails("https://good.test/name", "private_address");
  await fails("https://good.test/plain", "bad_link");
  await fails("https://good.test/file", "bad_link");
  await fails("https://good.test/loop", "redirects");
  await fails("https://good.test/none", "http_404");
  await fails("https://good.test/big", "too_large", { maxBytes: 1e6 });
  await fails("https://good.test/bomb", "too_large", { maxBytes: 1e6 });
  await fails("https://good.test/slow", "timeout", { timeout: 300 });
  await fails("https://good.test/ok", "timeout", { timeout: 300, resolve: () => new Promise(() => {}) });
  net.asked.length = 0;
  await net.read("https://good.test/ok");
  assert.deepEqual(net.asked, ["good.test"]); // resolved once: the checked address is the one contacted
  net.close();
});

test("a refused calendar keeps its last known dates and says why", async () => {
  // Written straight into the database, as if it had been saved before this check existed.
  const id = insert("feeds", { room_id: double.id, channel: "Airbnb", url: "https://localhost/x.ics", units: 1, token: "loop" });
  insert("blocks", { room_id: double.id, start: day(90), end: day(92), units: 1, reason: "Airbnb", feed_id: id, uid: "u1" });
  await syncFeeds(id);
  assert.deepEqual([get("SELECT last_error e FROM feeds WHERE id=?", id).e, get("SELECT COUNT(*) n FROM blocks WHERE feed_id=?", id).n], ["private_address", 1]);
  run("DELETE FROM blocks WHERE feed_id=?", id);
  run("DELETE FROM feeds WHERE id=?", id);
});

test("orders sent from another site are refused", async () => {
  const send = (headers) => web.post("/api/admin/logout", {}, headers).then((r) => r.status);
  assert.equal(await send({ Origin: "https://evil.test" }), 403);
  assert.equal(await send({ Origin: "null" }), 403);
  assert.equal(await send({ "Sec-Fetch-Site": "cross-site" }), 403);
  assert.equal(await send({ Origin: web.base }), 200);
  assert.equal(await send({ Origin: "https://example.test" }), 200); // SITE_URL
  assert.equal((await web.post("/api/bookings", { ...guest }, { Origin: "https://evil.test" })).status, 403);
});

test("pages carry strict headers and allow only their own scripts", async () => {
  const dist = path.join(folder, "dist");
  mkdirSync(path.join(dist, "assets"), { recursive: true });
  writeFileSync(path.join(dist, "index.html"), `<!doctype html><html lang="en"><head><!--head--><!--/head--><script>known()</script></head><body><script type="module" src="/assets/a.js"></script></body></html>`);
  const nasty = "</script><script>alert(1)</script>";
  saveSetting("phone", nasty);
  const server = await new Promise((r) => { const s = createApp({ dist }).listen(0, () => r(s)); });
  const page = await fetch(`http://localhost:${server.address().port}/en`);
  const policy = page.headers.get("content-security-policy");
  const html = await page.text();
  server.closeAllConnections();
  server.close();
  saveSetting("phone", "");
  assert.match(policy, /script-src 'self' 'sha256-[^' ]+';/);
  for (const part of ["object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"]) assert.ok(policy.includes(part), part);
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  assert.match(page.headers.get("permissions-policy"), /camera=\(\)/);
  assert.equal(page.headers.get("x-powered-by"), null);
  assert.ok(!html.includes("<script>alert(1)"));
  assert.equal(JSON.parse(html.match(/id="site-data">([\s\S]*?)<\/script>/)[1]).contact.phone, nasty);
});

test("links in e-mails never follow the address a visitor typed", async () => {
  const body = JSON.stringify({ ...guest, arrival: day(100), departure: day(104), guests: 1, profile: "international", roomId: dorm.id });
  const status = await new Promise((done, failed) => { // fetch does not let us choose the Host header
    const headers = { Host: "evil.test", "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) };
    http.request(web.base + "/api/bookings", { method: "POST", headers }, (res) => res.resume().on("end", () => done(res.statusCode))).on("error", failed).end(body);
  });
  assert.equal(status, 200);
  const { html } = get("SELECT html FROM outbox ORDER BY id DESC LIMIT 1");
  assert.ok(html.includes("https://example.test/") && !html.includes("evil.test"));
});

test("one visitor cannot empty the calendar with requests", () => {
  const ask = (x, from) => createBooking({ ...guest, arrival: day(200), departure: day(230), guests: 6, profile: "international", roomId: dorm.id, ...x }, { address: from });
  const short = { arrival: day(240), departure: day(244), guests: 1 };
  const first = ask({}, "9.9.9.9"); // 6 beds, 30 nights: the most one visitor may hold
  assert.throws(() => ask(short, "9.9.9.9"), code("open_requests")); // another name, same place
  assert.throws(() => ask({ arrival: day(240), departure: day(300) }, "8.8.4.4"), code("open_requests")); // too much in one go
  rejectBooking(first, { reason: "Test" }, "Tester");
  const phone = "0611223344";
  const booked = [0, 1, 2].map((i) => ask({ arrival: day(240 + i * 5), departure: day(244 + i * 5), guests: 1, phone: i ? "+212 611-223-344" : phone }, "7.0.0." + i));
  assert.throws(() => ask({ ...short, phone }, "7.0.0.9"), code("open_requests")); // same person, elsewhere
  booked.forEach((b) => rejectBooking(b, { reason: "Test" }, "Tester"));
  assert.ok(ask({ ...short, phone }, "7.0.0.9")); // answered requests no longer count
});

test("too many calls from one visitor are slowed down", async () => {
  const other = await serve(); // its own counters
  const answers = await Promise.all(Array.from({ length: 125 }, () => fetch(other.base + "/api/availability")));
  assert.equal(answers.filter((r) => r.status === 429).length, 5);
  other.close();
  assert.equal(visitorOf("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(visitorOf("2a03:2880:1:2:aaaa::1"), visitorOf("2a03:2880:1:2:bbbb:1:2:3"));
  assert.notEqual(visitorOf("2a03:2880:1:2::1"), visitorOf("2a03:2880:1:3::1"));
  assert.equal(visitorOf("::1"), "0:0:0:0::/64");
});

test("odd bodies are refused politely, never with a server error", async () => {
  const b = createBooking({ ...guest, arrival: day(120), departure: day(124), guests: 1, profile: "international", roomId: dorm.id });
  const stay = { ...guest, arrival: day(130), departure: day(134), guests: 1, roomId: dorm.id };
  const odd = [undefined, null, [], [[]], "text", 5, {}, { key: {} }, { key: [b.token] }, { key: b.token, guests: "x" }, { key: b.token, guests: [null] }, { key: b.token, guests: [{ name: {}, birth: [] }] },
    { arrival: {}, departure: [], guests: "6", roomId: {} }, { ...stay, arrival: "2027-02-30", departure: "2027-03-02" }, { ...stay, guests: 1e9 }, { ...stay, roomId: "1 OR 1=1" }, { ...stay, extras: [null, 5, { id: {}, days: "x" }] }, { ...stay, promo: { a: 1 } },
    { subject: {}, email: "a@b.co", fields: { constructor: 2 } }, { path: { a: 1 } }];
  for (const url of ["quote", "bookings", `bookings/${b.ref}/cancel`, `bookings/${b.ref}/checkin`, "message", "visit", "admin/logout"]) {
    const other = await serve(); // so that limits do not hide an error
    const codes = await Promise.all(odd.map((x) => other.post("/api/" + url, x).then((r) => r.status)));
    assert.ok(codes.every((c) => c < 500), `${url}: ${codes}`);
    other.close();
  }
  for (const url of ["rooms", "settings", "bookings", "people", "quote"]) for (const x of odd) {
    const r = await (url === "settings" ? web.put : web.post)("/api/admin/" + url, x, { cookie });
    assert.ok(r.status < 500, `${url} ${JSON.stringify(x)?.slice(0, 80)}: ${r.status}`);
  }
  const raw = (body) => fetch(web.base + "/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  const broken = await raw("{");
  assert.deepEqual([broken.status, await broken.json()], [400, { error: "invalid" }]);
  assert.equal((await raw(JSON.stringify({ a: "x".repeat(5e5) }))).status, 413);
});

test("only real pictures are stored, under names we choose, and unused ones go after a month", async () => {
  const send = (body, type = "image/jpeg") => fetch(web.base + "/api/admin/photos", { method: "POST", headers: { cookie, "Content-Type": type }, body });
  assert.equal((await send(Buffer.from("<svg onload=alert(1)>............"), "image/svg+xml")).status, 400);
  assert.equal((await send(Buffer.from("<html><script>alert(1)</script>"))).status, 400);
  const save = async () => (await (await send(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]))).json()).url;
  const [used, old, fresh] = [await save(), await save(), await save()];
  assert.match(used, /^\/uploads\/[0-9a-f]{20}\.jpg$/);
  for (const p of ["/uploads/..%2fmirava.db", "/uploads/%2e%2e/data.key", "/uploads/..%5cdata.key", "/uploads/../mirava.db"]) assert.ok([400, 403, 404].includes((await fetch(web.base + p)).status), p);
  const file = (url) => path.join(folder, url);
  for (const url of [used, old]) utimesSync(file(url), new Date("2020-01-01"), new Date("2020-01-01"));
  saveSetting("photos", { hero: used });
  purgePhotos();
  assert.deepEqual([used, old, fresh].map((u) => existsSync(file(u))), [true, false, true]);
  saveSetting("photos", {}); // just replaced: recent backups may still show it
  purgePhotos();
  assert.ok(existsSync(file(used)));
});
