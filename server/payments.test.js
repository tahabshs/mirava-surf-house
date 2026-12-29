import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { code, day, guest, serve } from "./test-setup.js";

const { all, db, run, saveSetting, update } = await import("./db.js");
const { byId, createBooking } = await import("./bookings.js");
const { cancelBooking, confirmBooking } = await import("./lifecycle.js");
const { correctLine, paymentsOf, recordPayment, recordRefund } = await import("./payments.js");

const [dorm] = all("SELECT * FROM rooms ORDER BY id");
const me = "Tester";
let web, at = 20;
before(async () => { web = await serve(); });
after(() => web.close());
/** A confirmed stay of 1440 MAD with a deposit of 432, on dates nobody else uses. */
const stay = (x = {}) => { at += 5; return confirmBooking(createBooking({ arrival: day(at), departure: day(at + 4), guests: 2, profile: "international", roomId: dorm.id, ...guest, ...x }), me); };
const cash = (amount, x = {}) => ({ amount, method: "cash", ...x });

test("payment status follows the lines written down", () => {
  const b = stay();
  assert.deepEqual([b.total, b.deposit, b.paid, b.balance, b.payment_status], [1440, 432, 0, 1440, "UNPAID"]);
  let now = recordPayment(b, cash(432, { kind: "deposit", method: "transfer", reference: "VIR-1", paidOn: day(-1) }), me);
  assert.deepEqual([now.paid, now.balance, now.payment_status], [432, 1008, "DEPOSIT_RECEIVED"]);
  now = recordPayment(b, cash(500), me);
  assert.deepEqual([now.paid, now.balance, now.payment_status], [932, 508, "PARTIALLY_PAID"]);
  now = recordPayment(b, cash(508), me);
  assert.deepEqual([now.balance, now.payment_status], [0, "FULLY_PAID"]);
  const [first] = paymentsOf(b.id);
  assert.deepEqual([first.kind, first.amount, first.method, first.reference, first.paid_on, first.author], ["deposit", 432, "transfer", "VIR-1", day(-1), me]);
});

test("opening or confirming a booking never marks it as paid", () => {
  const b = stay();
  byId(b.id);
  assert.equal(byId(b.id).payment_status, "UNPAID");
  assert.equal(paymentsOf(b.id).length, 0);
});

test("more than the total is refused unless someone writes why", () => {
  const b = stay();
  recordPayment(b, cash(1400), me);
  assert.throws(() => recordPayment(b, cash(41), me), (e) => e.code === "over_total" && e.extra.max === 40);
  assert.throws(() => recordPayment(b, cash(1_000_000), me), code("over_total"));
  assert.equal(byId(b.id).paid, 1400);
  assert.equal(recordPayment(b, cash(100, { adjustment: "Late check-out agreed" }), me).paid, 1500);
  assert.equal(paymentsOf(b.id).at(-1).adjustment, "Late check-out agreed");
  // The database refuses it too, whatever the code does.
  assert.throws(() => run("INSERT INTO payments (booking_id, created, paid_on, kind, amount, method, author) VALUES (?,'x','2026-01-01','payment',1,'cash','x')", b.id), /written reason/);
});

test("bad amounts, dates and methods are refused", () => {
  const b = stay();
  for (const amount of [0, -5, 1.5, "100", null, NaN, 1e9]) assert.throws(() => recordPayment(b, cash(amount), me), code("amount"), String(amount));
  assert.throws(() => recordPayment(b, cash(10, { paidOn: day(1) }), me), code("paid_on"));
  assert.throws(() => recordPayment(b, cash(10, { paidOn: "2026-02-31" }), me), code("paid_on"));
  assert.throws(() => recordPayment(b, { amount: 10, method: "bitcoin" }, me), code("method"));
  assert.throws(() => recordPayment(b, { amount: 10 }, me), code("method"));
  saveSetting("paymentMethods", ["Card at reception"]);
  assert.equal(recordPayment(b, { amount: 10, method: "Card at reception" }, me).paid, 10);
  saveSetting("paymentMethods", []);
  assert.equal(byId(b.id).paid, 10);
});

test("a request takes no money before the house confirms it, a cancelled stay owes nothing", () => {
  at += 5;
  const asked = createBooking({ arrival: day(at), departure: day(at + 4), guests: 1, profile: "international", roomId: dorm.id, ...guest });
  assert.throws(() => recordPayment(asked, cash(10), me), code("not_confirmed"));
  const off = cancelBooking(asked, { by: "house", reason: "Guest asked" });
  assert.equal(off.balance, 0);
  assert.throws(() => recordPayment(off, cash(10), me), (e) => e.code === "over_total" && e.extra.max === 0);
});

test("refunds are written down by hand and follow the cancellation", () => {
  const b = stay();
  recordPayment(b, cash(1000), me);
  assert.throws(() => recordRefund(b, cash(1001), me), code("over_paid"));
  recordRefund(b, cash(100, { note: "Lesson cancelled by the sea" }), me);
  assert.throws(() => cancelBooking(byId(b.id), { by: "house", reason: "Storm", refund: 901 }), code("amount"));
  const off = cancelBooking(byId(b.id), { by: "house", reason: "Storm", refund: 600 });
  assert.deepEqual([off.paid, off.refund_due, off.payment_status], [900, 600, "PARTIALLY_PAID"]); // cancelling alone gives nothing back
  let now = recordRefund(off, cash(200), me);
  assert.equal(now.refund_due, 400);
  now = recordRefund(off, cash(400), me);
  assert.deepEqual([now.paid, now.refund_due, now.payment_status], [300, 0, "REFUNDED"]);
  const all = stay();
  recordPayment(all, cash(500), me);
  assert.equal(recordRefund(all, cash(500), me).payment_status, "REFUNDED");
});

test("a mistake is corrected by an opposite line, once, and nothing is erased", () => {
  const b = stay();
  recordPayment(b, cash(1000), me);
  const [wrong] = paymentsOf(b.id);
  assert.throws(() => correctLine(b, { payment: wrong.id, note: "" }, me), code("reason"));
  const now = correctLine(b, { payment: wrong.id, note: "Typed on the wrong booking" }, me);
  assert.deepEqual([now.paid, now.payment_status, paymentsOf(b.id).length], [0, "UNPAID", 2]);
  assert.throws(() => correctLine(b, { payment: wrong.id, note: "Again" }, me), code("corrected"));
  assert.throws(() => correctLine(b, { payment: paymentsOf(b.id)[1].id, note: "Undo" }, me), code("corrected"));
  assert.throws(() => correctLine(stay(), { payment: wrong.id, note: "Other booking" }, me), code("not_found"));
  assert.throws(() => update("payments", wrong.id, { amount: 1 }), /never changed/);
  assert.throws(() => run("DELETE FROM payments WHERE id=?", wrong.id), /never deleted/);
  recordPayment(b, cash(300), me);
  const paid = paymentsOf(b.id).at(-1);
  recordRefund(b, cash(300), me);
  assert.throws(() => correctLine(b, { payment: paid.id, note: "Money already returned" }, me), code("refund_first"));
  assert.equal(correctLine(b, { payment: paymentsOf(b.id).at(-1).id, note: "Refund never left" }, me).paid, 300);
});

test("two payments typed at the same moment cannot pass the total together", async () => {
  const b = stay();
  const { headers } = await web.post("/api/admin/login", { password: "test-password" });
  const cookie = headers.get("set-cookie").split(";")[0];
  const answers = await Promise.all(Array.from({ length: 6 }, () => web.post(`/api/admin/bookings/${b.id}/payment`, cash(1000), { cookie })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409]);
  assert.equal(byId(b.id).paid, 1000);
  const csv = await (await fetch(`${web.base}/api/admin/export/payments.csv`, { headers: { cookie } })).text();
  assert.match(csv, new RegExp(`"${b.ref}";"Test Guest";"Paiement";"Espèces";"1000"`));
});

test("confirmed guests see the deposit and how to send it, nobody else does", async () => {
  saveSetting("paymentInfo", { en: "", fr: "RIB 000 111", ar: "" });
  at += 5;
  const b = createBooking({ arrival: day(at), departure: day(at + 4), guests: 1, profile: "international", roomId: dorm.id, ...guest });
  const page = async () => (await fetch(`${web.base}/api/bookings/${b.ref}?key=${b.token}`)).json();
  assert.deepEqual([(await page()).status, (await page()).depositDue, (await page()).depositInfo], ["REQUESTED", 0, ""]);
  confirmBooking(b, me);
  assert.deepEqual([(await page()).depositDue, (await page()).depositInfo], [b.deposit, "RIB 000 111"]);
  assert.match(db.prepare("SELECT html FROM outbox ORDER BY id DESC").get().html, /RIB 000 111/);
  assert.ok(!(await (await fetch(`${web.base}/api/site`)).text()).includes("RIB"));
  recordPayment(b, cash(b.deposit, { kind: "deposit" }), me);
  assert.equal((await page()).depositInfo, "");
});
