// One price, worked out on the server, the same everywhere, and fixed once it has been agreed.
import { code, day, guest, serve } from "./test-setup.js";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { all, get, insert, run, saveSetting } = await import("./db.js");
const { availability, byId, createBooking, createManual, quote } = await import("./bookings.js");
const { cancelBooking, confirmBooking } = await import("./lifecycle.js");
const { formatMoney } = await import("../shared/property.js");

const [dorm, double] = all("SELECT * FROM rooms ORDER BY id"); // 180 a bed, 550 a room for two
const lesson = get("SELECT * FROM activities WHERE price=300");
const ask = (x = {}) => ({ arrival: "2031-05-10", departure: "2031-05-14", guests: 1, profile: "international", roomId: dorm.id, ...guest, ...x });
const total = (x, options) => quote(ask(x), options).total;
const season = (start, end, percent, prices = {}) => insert("seasons", { name: "S", start, end, percent, prices });
let web;
before(async () => { web = await serve(); });
after(() => web.close());
beforeEach(() => { run("DELETE FROM seasons"); run("DELETE FROM promos"); });

test("nights are counted from arrival to departure, also across months, leap days and changes of the clock", () => {
  const nights = (arrival, departure) => quote(ask({ arrival, departure }), { staff: true });
  assert.deepEqual([nights("2031-05-10", "2031-05-11").nights, nights("2031-05-10", "2031-05-11").total], [1, 180]); // one night, taken at the desk
  assert.equal(nights("2030-12-30", "2031-01-03").total, 4 * 180);
  assert.equal(nights("2032-02-27", "2032-03-02").total, 4 * 180); // 2032 has a 29 February
  assert.equal(nights("2031-03-28", "2031-04-01").total, 4 * 180); // Europe moves its clocks on the 30th
  assert.throws(() => nights("2031-05-10", "2031-05-10"), code("dates"));
  assert.throws(() => nights("2031-05-10", "2031-05-09"), code("dates"));
  assert.throws(() => nights("2031-02-29", "2031-03-04"), code("dates"));
  assert.throws(() => nights("2031-05-10", "2031-07-10"), code("too_long"));
});

test("each night has the price of its own season, first and last day included", () => {
  season("2031-05-12", "2031-05-13", 50, { [double.id]: 700 });
  assert.equal(total(), 180 + 180 + 270 + 270);
  assert.equal(total({ arrival: "2031-05-13", departure: "2031-05-17" }), 270 + 3 * 180); // its last night, then the normal price
  assert.equal(total({ arrival: "2031-05-08", departure: "2031-05-12" }), 4 * 180); // leaving on its first day costs nothing more
  assert.equal(total({ roomId: double.id, guests: 2 }), 550 * 2 + 700 * 2); // a price of its own wins over the percentage
  season("2031-06-01", "2031-06-30", -10);
  assert.equal(total({ arrival: "2031-06-29", departure: "2031-07-03" }), 162 + 162 + 180 + 180);
});

test("amounts are whole, rounded once per night, and the lines add up to the total", () => {
  season("2031-05-10", "2031-05-20", 7); // 192.6 a night
  const q = quote(ask({ guests: 3, extras: [{ id: lesson.id, days: ["2031-05-11", "2031-05-12"], qty: 3 }] }));
  assert.equal(q.lines[0].amount, 193 * 4 * 3);
  insert("promos", { code: "ODD", percent: 13, active: 1 });
  const cheaper = quote(ask({ guests: 3, promo: "odd", extras: [{ id: lesson.id, days: ["2031-05-11"], qty: 1 }] }));
  assert.equal(cheaper.lines.at(-1).amount, -Math.round((193 * 12 + 300) * 0.13));
  for (const x of [q, cheaper]) {
    assert.equal(x.lines.reduce((n, l) => n + l.amount, 0), x.total);
    assert.ok([x.total, x.deposit, ...x.lines.map((l) => l.amount)].every(Number.isInteger));
    assert.equal(x.deposit, Math.ceil(x.total * 0.3));
  }
  const share = (n) => { saveSetting("depositPercent", n); return quote(ask()).deposit; };
  assert.deepEqual([share(0), share(100), share(30)], [0, quote(ask()).total, Math.ceil(quote(ask()).total * 0.3)]);
});

test("promo codes: their dates, their nights, their number of uses", () => {
  const promo = (x) => { run("DELETE FROM promos"); insert("promos", { code: "SURF", percent: 10, active: 1, ...x }); const q = quote(ask({ promo: "SURF" })); return q.promoError ? "refused" : q.total; };
  assert.equal(promo({}), 720 - 72);
  assert.equal(promo({ start: day(0), end: day(0) }), 648); // good for today only, and today it is
  assert.equal(promo({ end: day(-1) }), "refused");
  assert.equal(promo({ start: day(1) }), "refused");
  assert.equal(promo({ active: 0 }), "refused");
  assert.equal(promo({ min_nights: 5 }), "refused");
  assert.equal(promo({ min_nights: 4 }), 648);
  assert.equal(promo({ percent: 100 }), 0);
  assert.equal(promo({ max_uses: 1 }), 648);
  const used = createBooking(ask({ promo: "SURF" }));
  assert.equal(quote(ask({ promo: "SURF" })).promoError, true); // used up
  assert.throws(() => createBooking(ask({ promo: "SURF" })), code("promo"));
  cancelBooking(used, { by: "guest" });
  assert.equal(quote(ask({ promo: "SURF" })).total, 648); // given back with the place
  assert.equal(quote(ask({ promo: "'; DROP TABLE promos; --" })).promoError, true);
});

test("the number of guests decides how many beds or rooms are paid, within what the house has", () => {
  assert.deepEqual([1, 2, 6].map((guests) => total({ guests })), [720, 1440, 4320]); // a bed each
  assert.deepEqual([1, 2, 3, 4].map((guests) => total({ guests, roomId: double.id })), [2200, 2200, 4400, 4400]); // a room for two, even for one
  assert.throws(() => total({ guests: 7 }), code("unavailable"));
  assert.throws(() => total({ guests: 5, roomId: double.id }), code("unavailable"));
  for (const guests of [0, -1, 13, 1.5, "many", null]) assert.throws(() => total({ guests }), code("guests"), String(guests));
});

test("the same price on the calendar, in the quote, in the booking, for the guest, in the back office and in the export", async () => {
  season("2031-05-12", "2031-05-31", 25);
  insert("promos", { code: "SAME", percent: 15, active: 1 });
  const wish = ask({ guests: 2, promo: "SAME", extras: [{ id: lesson.id, days: ["2031-05-11"], qty: 2 }] });
  const nights = availability("2031-05-10", "2031-05-14").find((r) => r.id === dorm.id).nights;
  const stay = Object.values(nights).reduce((n, [, price]) => n + price * 2, 0);
  const q = await (await web.post("/api/quote", { ...wish, total: 1, price: 1, lines: [], deposit: 0 })).json(); // prices sent by a browser are ignored
  assert.equal(q.total, stay + 600 - Math.round((stay + 600) * 0.15));
  const { ref, key } = await (await web.post("/api/bookings", { ...wish, expected: q.total, total: 1, paid: 9999, status: "CONFIRMED" })).json();
  const stored = get("SELECT * FROM stays WHERE ref=?", ref);
  assert.deepEqual([stored.total, stored.paid, stored.status, stored.deposit], [q.total, 0, "REQUESTED", q.deposit]);
  const seen = await (await web.get(`/api/bookings/${ref}?key=${key}`)).json();
  const cookie = await web.as("OWNER");
  const office = await (await web.get(`/api/admin/bookings/${stored.id}`, { cookie })).json();
  const csv = await (await web.get("/api/admin/export/bookings.csv?from=2031-05-01&to=2031-05-31", { cookie })).text();
  assert.deepEqual([seen.total, office.booking?.total ?? office.total], [q.total, q.total]);
  assert.ok(csv.split("\r\n").find((l) => l.includes(ref)).includes(`"${q.total}"`));
  assert.match(get("SELECT html FROM outbox WHERE booking_id=?", stored.id).html.replace(/[\s\u00a0\u202f]/g, ""), new RegExp(`${q.total}MAD`));
});

test("an agreed price does not move when prices, seasons or codes change", () => {
  insert("promos", { code: "OLD", percent: 10, active: 1 });
  const b = createManual(ask({ arrival: day(50), departure: day(54), promo: "OLD" }), "Tester");
  const asked = createBooking(ask({ arrival: day(50), departure: day(54) }));
  run("UPDATE rooms SET price=999 WHERE id=?", dorm.id);
  season(day(40), day(60), 100);
  run("DELETE FROM promos");
  confirmBooking(asked, { name: "Tester", role: "OWNER" });
  assert.deepEqual([byId(b.id).total, byId(b.id).lines[0].amount, byId(asked.id).total], [648, 720, 720]);
  assert.equal(quote(ask({ arrival: day(50), departure: day(54) })).total, 1998 * 4); // new guests pay the new one
  run("UPDATE rooms SET price=180 WHERE id=?", dorm.id);
});

test("amounts are written with their currency, in each language", () => {
  const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/[\u200e\u200f]/g, "");
  assert.deepEqual(["en", "fr"].map((l) => plain(formatMoney(12500, l, "MAD"))), ["12,500 MAD", "12 500 MAD"]);
  assert.match(plain(formatMoney(12500, "ar", "MAD")), /^12\.500 درهم$/);
  assert.match(plain(formatMoney(0, "fr", "EUR")), /^0 (EUR|€)$/);
  assert.match(plain(formatMoney(-450, "en", "MAD")), /^[-−]450 MAD$/);
});
