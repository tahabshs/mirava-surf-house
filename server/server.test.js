import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { code, day, guest, serve } from "./test-setup.js";

const { all, get, insert, run, saveSetting, update } = await import("./db.js");
const { availability, byId, createBooking, quote } = await import("./bookings.js");
const { cancelBooking, expireHolds } = await import("./lifecycle.js");
const { recordPayment } = await import("./payments.js");
const { applyFeed, exportFeed, parseCalendar } = await import("./ical.js");

const [dorm, double] = all("SELECT * FROM rooms ORDER BY id");
const lesson = get("SELECT * FROM activities WHERE price=300");
const ask = (x = {}) => ({ arrival: day(30), departure: day(34), guests: 2, profile: "international", roomId: dorm.id, ...guest, ...x });
let web, base, post;
before(async () => { web = await serve(); ({ base, post } = web); });
after(() => web.close());

test("price: beds, rooms, seasons, extras, deposit", () => {
  assert.equal(quote(ask()).total, 180 * 2 * 4);
  assert.equal(quote(ask({ roomId: double.id, guests: 3 })).total, 550 * 2 * 4);
  const q = quote(ask({ extras: [{ id: lesson.id, days: [day(31), day(32), day(32)], qty: 2 }] }));
  assert.equal(q.total, 1440 + 300 * 2 * 2);
  assert.equal(q.deposit, Math.ceil(q.total * 0.3));
  const id = insert("seasons", { name: "High", start: day(32), end: day(33), percent: 50, prices: { [double.id]: 700 } });
  assert.equal(quote(ask()).total, 2 * (180 + 180 + 270 + 270));
  assert.equal(quote(ask({ roomId: double.id })).total, 550 * 2 + 700 * 2);
  run("DELETE FROM seasons WHERE id=?", id);
});

test("rules: minimum stay by profile, past dates, bad extras, promo codes", () => {
  assert.throws(() => quote(ask({ departure: day(33) })), code("min_stay"));
  assert.equal(quote(ask({ departure: day(32), profile: "moroccan" })).nights, 2);
  assert.throws(() => quote(ask({ departure: day(31), profile: "moroccan" })), code("min_stay"));
  assert.throws(() => quote(ask({ arrival: day(-1) })), code("past"));
  assert.throws(() => quote(ask({ arrival: "2027-02-30" })), code("dates"));
  assert.throws(() => quote(ask({ guests: 1.5 })), code("guests"));
  assert.throws(() => quote(ask({ extras: [{ id: lesson.id, days: [day(40)], qty: 1 }] })), code("extras"));
  assert.throws(() => quote(ask({ extras: [{ id: lesson.id, days: [day(31)], qty: -3 }] })), code("extras"));
  insert("promos", { code: "WAVE10", percent: 10, max_uses: 1, active: 1 });
  assert.equal(quote(ask({ promo: " wave10 " })).total, 1440 - 144);
  assert.equal(quote(ask({ promo: "NOPE" })).promoError, true);
  assert.throws(() => createBooking(ask({ promo: "NOPE" })), code("promo"));
  assert.throws(() => createBooking(ask({ terms: false })), code("terms"));
  assert.throws(() => createBooking(ask({ expected: 1 })), code("price_changed"));
});

test("no bed is sold twice, and leaving day is free for the next guest", () => {
  const at = { arrival: day(60), departure: day(64) };
  const first = createBooking(ask({ ...at, guests: 4 }));
  assert.throws(() => createBooking(ask({ ...at, guests: 3 })), code("unavailable"));
  createBooking(ask({ ...at, guests: 2 }));
  assert.throws(() => createBooking(ask({ arrival: day(63), departure: day(67), guests: 1 })), code("unavailable"));
  assert.equal(quote(ask({ arrival: day(64), departure: day(68), guests: 6 })).units, 6);
  assert.equal(availability(day(60), day(65))[0].nights[day(63)][0], 0);
  assert.equal(availability(day(60), day(65))[0].nights[day(64)][0], 6);
  cancelBooking(first, { by: "guest" });
  assert.equal(quote(ask({ ...at, guests: 4 })).units, 4);
});

test("a request sent again because the answer got lost is one request", async () => {
  const body = ask({ arrival: day(300), departure: day(304), attempt: "a1b2c3d4e5f6a7b8c9d0e1f2" });
  const count = () => get("SELECT COUNT(*) n FROM bookings WHERE arrival=?", day(300)).n;
  const answers = await Promise.all([1, 2].map(async () => (await post("/api/bookings", body)).json()));
  assert.deepEqual([answers[0].ref, answers[0].key], [answers[1].ref, answers[1].key]);
  assert.equal(count(), 1);
  assert.equal(get("SELECT COUNT(*) n FROM outbox WHERE booking_id=(SELECT id FROM bookings WHERE ref=?)", answers[0].ref).n, 1); // the guest is written to once
  await post("/api/bookings", { ...body, attempt: "short" }); // without a usable name it counts as a new one
  assert.equal(count(), 2);
  run("UPDATE bookings SET hold_until='2020-01-01' WHERE arrival=?", day(300));
});

test("an unanswered request gives its beds back", () => {
  const b = createBooking(ask({ arrival: day(80), departure: day(84), guests: 6 }));
  assert.throws(() => quote(ask({ arrival: day(80), departure: day(84) })), code("unavailable"));
  update("bookings", b.id, { hold_until: "2020-01-01T00:00:00.000Z" });
  assert.equal(quote(ask({ arrival: day(80), departure: day(84), guests: 6 })).units, 6);
  expireHolds();
  assert.equal(byId(b.id).status, "EXPIRED");
});

test("cancelling refunds what the policy says", () => {
  for (const [away, percent] of [[30, 100], [10, 50], [3, 0]]) {
    const b = createBooking(ask({ arrival: day(away), departure: day(away + 4), roomId: double.id }));
    update("bookings", b.id, { status: "CONFIRMED" });
    recordPayment(b, { amount: 1000, method: "cash" }, "Tester");
    assert.equal(cancelBooking(byId(b.id), { by: "guest" }).refund_due, percent * 10);
  }
});

test("calendars: import blocks beds, our own bookings do not echo back", () => {
  const airbnb = insert("feeds", { room_id: double.id, channel: "Airbnb", url: "", units: 1, token: "aaa" });
  const booking = insert("feeds", { room_id: double.id, channel: "Booking", url: "", units: 1, token: "bbb" });
  const ics = (...e) => `BEGIN:VCALENDAR\r\n${e.map(([u, a, b]) => `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${a.replaceAll("-", "")}\r\nDTEND;VALUE=DATE:${b.replaceAll("-", "")}\r\nUID:${u.slice(0, 5)}\r\n ${u.slice(5)}\r\nEND:VEVENT`).join("\r\n")}\r\nEND:VCALENDAR`;
  const F = (id) => get("SELECT * FROM feeds WHERE id=?", id);
  const parsed = parseCalendar(ics(["abcdefgh", day(140), day(143)]));
  assert.deepEqual(parsed, [{ uid: "abcdefgh", start: day(140), end: day(143) }]);
  assert.throws(() => parseCalendar("<html>"));
  applyFeed(F(airbnb), parsed);
  assert.throws(() => quote(ask({ arrival: day(140), departure: day(144), guests: 3, roomId: double.id })), code("unavailable"));
  assert.ok(!exportFeed("bbb").includes("BEGIN:VEVENT\r\nUID:full-" + double.id + "-" + day(140))); // one of two rooms is still free
  createBooking(ask({ arrival: day(139), departure: day(143), guests: 2, roomId: double.id }));
  assert.ok(exportFeed("bbb").includes(`DTSTART;VALUE=DATE:${day(140).replaceAll("-", "")}`));
  assert.ok(!exportFeed("aaa").includes(`DTSTART;VALUE=DATE:${day(140).replaceAll("-", "")}`)); // Airbnb never gets its own block back
  applyFeed(F(booking), [{ uid: "echo", start: day(140), end: day(143) }]);
  assert.equal(get("SELECT echo FROM blocks WHERE uid='echo'").echo, 1);
  applyFeed(F(airbnb), []);
  assert.equal(all("SELECT * FROM blocks WHERE feed_id=?", airbnb).length, 0);
  assert.equal(exportFeed("zzz"), null);
});

test("web: private pages need their key, back office needs its password", async () => {
  const b = createBooking(ask({ arrival: day(150), departure: day(154) }));
  assert.equal((await fetch(`${base}/api/bookings/${b.ref}?key=nope`)).status, 404);
  const mine = await (await fetch(`${base}/api/bookings/${b.ref}?key=${b.token}`)).json();
  assert.equal(mine.status, "REQUESTED");
  assert.equal(mine.token, undefined);
  for (const gone of ["pay", "demo-pay"]) assert.equal((await post(`/api/bookings/${b.ref}/${gone}`, { key: b.token, accept: true })).status, 404, gone);
  for (const gone of ["callback", "return"]) assert.equal((await post(`/api/pay/cmi/${gone}`, {})).status, 404, gone);
  for (const p of ["overview", "bookings", "settings", "export/payments.csv", "export/backup.tar.gz", "rooms"]) assert.equal((await fetch(`${base}/api/admin/${p}`)).status, 401, p);
  const cookie = await web.as("OWNER");
  const settings = await (await fetch(`${base}/api/admin/settings`, { headers: { cookie } })).json();
  assert.equal(settings.secret, undefined);
  assert.equal((await fetch(`${base}/api/admin/settings`, { headers: { cookie: cookie.slice(0, -2) + "xx" } })).status, 401);
  const live = await fetch(`${base}/api/admin/mode`, { method: "PUT", headers: { cookie, "Content-Type": "application/json" }, body: '{"mode":"live"}' });
  assert.equal(live.status, 409); // examples are still there
  for (const p of ["overview", "calendar", "bookings", "messages", "outbox", "rooms", "seasons", "activities", "promos", "events", "feeds", "blocks", "overlaps", "export/payments.csv", "export/bookings.csv"])
    assert.equal((await fetch(`${base}/api/admin/${p}`, { headers: { cookie } })).status, 200, p);
  const evil = await post("/api/message", { subject: "Hi", email: "a@b.co", fields: { Name: "A" } });
  assert.deepEqual(await evil.json(), { stored: true, emailed: false });
});

test("test bookings never block real ones", () => {
  createBooking(ask({ arrival: day(160), departure: day(164), guests: 6 }));
  saveSetting("mode", "live");
  assert.equal(quote(ask({ arrival: day(160), departure: day(164), guests: 6 })).units, 6);
  saveSetting("mode", "test");
});
