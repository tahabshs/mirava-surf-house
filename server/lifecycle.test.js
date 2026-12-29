import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { code, day, guest, serve } from "./test-setup.js";

const { all, get, insert, run, update } = await import("./db.js");
const { byId, createBooking, createManual, freeUnits, quote } = await import("./bookings.js");
const life = await import("./lifecycle.js");
const { eventsOf } = await import("./history.js");
const { applyFeed, exportFeed } = await import("./ical.js");
const { paymentsOf, recordPayment } = await import("./payments.js");
const { NEXT, cancelBooking, changeStay, checkIn, checkOut, confirmBooking, expireHolds, markNoShow, planChange, rejectBooking, undoStep } = life;

const me = "Tester";
const [dorm, double] = all("SELECT * FROM rooms ORDER BY id"); // 6 beds at 180, 2 rooms at 550
const lesson = get("SELECT * FROM activities WHERE price=300");
let web, cookie, at = 10;
before(async () => {
  web = await serve();
  cookie = (await web.post("/api/admin/login", { password: "test-password" })).headers.get("set-cookie").split(";")[0];
});
after(() => web.close());
/** Fresh dates for each test, so tests never share nights. */
const dates = (nights = 4) => { at += 12; return { arrival: day(at), departure: day(at + nights) }; };
const ask = (x) => createBooking({ guests: 2, profile: "international", roomId: dorm.id, ...guest, ...x });
const sure = (x) => confirmBooking(ask(x), me);
const free = (room, d) => freeUnits(room, d.arrival, d.departure);
const lapse = (b) => { update("bookings", b.id, { hold_until: "2020-01-01T00:00:00.000Z" }); return byId(b.id); };
/** Opens the booking, looks at the new price, then saves, as the team does. */
const change = ({ id }, x) => { const b = byId(id); return changeStay(b, { ...x, expected: planChange(b, x).row.total }, me); };
const undo = ({ id }) => undoStep(byId(id), me);

test("a late confirmation never sells beds that were given to someone else", () => {
  const d = dates();
  const late = lapse(ask({ ...d, guests: 6 }));
  const other = sure({ ...d, guests: 6 });
  assert.throws(() => confirmBooking(late, me), code("unavailable"));
  expireHolds();
  assert.equal(byId(late.id).status, "EXPIRED");
  assert.throws(() => confirmBooking(late, me), code("unavailable"));
  cancelBooking(other, { by: "house", reason: "Test" }, me);
  assert.equal(confirmBooking(late, me).status, "CONFIRMED"); // free again: answering late is fine
});

test("an outside stay keeps its nights closed when our own booking on them is cancelled", () => {
  const d = dates();
  const feed = (channel, token) => get("SELECT * FROM feeds WHERE id=?", insert("feeds", { room_id: double.id, channel, url: "", units: 2, token }));
  const [airbnb, booking] = [feed("Airbnb", "out-a"), feed("Booking", "out-b")];
  const ours = sure({ ...d, roomId: double.id, guests: 4 });
  const stay = [{ uid: "guest-1", start: d.arrival, end: d.departure }];
  applyFeed(airbnb, stay);
  cancelBooking(ours, { by: "house", reason: "Test" }, me);
  assert.equal(free(double, d), 0);
  assert.throws(() => ask({ ...d, roomId: double.id }), code("unavailable"));
  // Until it is certain, it is not repeated to the other channel; after a day it is a normal outside stay.
  const inBooking = () => exportFeed("out-b").includes(d.arrival.replaceAll("-", ""));
  applyFeed(airbnb, stay);
  assert.equal(inBooking(), false);
  assert.ok(get("SELECT uncovered_since u FROM blocks WHERE uid='guest-1'").u);
  run("UPDATE blocks SET uncovered_since='2020-01-01T00:00:00.000Z' WHERE uid='guest-1'");
  applyFeed(airbnb, stay);
  assert.equal(get("SELECT echo FROM blocks WHERE uid='guest-1'").echo, 0);
  assert.equal(inBooking(), true);
  assert.ok(booking);
  applyFeed(airbnb, []);
  assert.equal(free(double, d), 2);
});

test("our own booking coming back from a channel does not block its confirmation or its changes", () => {
  const d = dates();
  const feed = get("SELECT * FROM feeds WHERE id=?", insert("feeds", { room_id: dorm.id, channel: "Airbnb", url: "", units: 6, token: "echo-a" }));
  const b = ask({ ...d, guests: 6 });
  applyFeed(feed, [{ uid: "echo-1", start: d.arrival, end: d.departure }]);
  // It could also be a real sale made on the channel meanwhile: the house has to say that it looked.
  assert.deepEqual(life.doubtsAbout(b).map((x) => [x.channel, x.start, x.end]), [["Airbnb", d.arrival, d.departure]]);
  assert.throws(() => confirmBooking(b, me), code("check_channel"));
  assert.equal(byId(b.id).status, "REQUESTED");
  assert.equal(confirmBooking(b, me, { checked: true }).status, "CONFIRMED");
  assert.deepEqual(life.doubtsAbout(byId(b.id)), []);
  assert.equal(change(b, { departure: day(at + 5) }).departure, day(at + 5));
  assert.equal(change(b, { departure: day(at + 3) }).departure, day(at + 3));
  applyFeed(feed, []);
});

test("places sold on a channel while a request was waiting stop its confirmation", () => {
  const d = dates();
  const b = ask({ ...d, guests: 3 });
  insert("blocks", { room_id: dorm.id, start: d.arrival, end: d.departure, units: 4, reason: "Airbnb" });
  assert.throws(() => confirmBooking(b, me), code("unavailable"));
  assert.equal(byId(b.id).status, "REQUESTED");
  run("DELETE FROM blocks WHERE reason='Airbnb' AND feed_id IS NULL");
});

test("the database refuses an oversold night, whatever the code does", () => {
  const d = dates();
  const full = sure({ ...d, guests: 6 });
  const { id, paid, refunded, beyond_deposit, balance, refund_due, payment_status, ...row } = full;
  assert.throws(() => insert("bookings", { ...row, ref: "X-1", units: 1, guests: 1 }), /already full/);
  insert("bookings", { ...row, ref: "X-2", units: 1, guests: 1, arrival: d.departure, departure: day(at + 5) }); // leaving day is free
  const near = sure({ arrival: day(at + 4), departure: day(at + 8), guests: 5 });
  assert.throws(() => update("bookings", near.id, { arrival: day(at + 3) }), /already full/);
  assert.throws(() => update("bookings", near.id, { units: 6 }), /already full/);
  assert.throws(() => update("bookings", sure({ ...d, roomId: double.id }).id, { room_id: dorm.id }), /already full/);
  const gone = byId(cancelBooking(near, { by: "house", reason: "Test" }, me).id);
  sure({ arrival: day(at + 4), departure: day(at + 8), guests: 5 });
  assert.throws(() => update("bookings", gone.id, { status: "CONFIRMED" }), /already full/);
});

test("only the allowed status changes are possible", () => {
  const steps = {
    CONFIRMED: (b) => confirmBooking(b, me), REJECTED: (b) => rejectBooking(b, { reason: "Closed that week" }, me), CANCELLED: (b) => cancelBooking(b, { by: "house", reason: "Test" }, me),
    CHECKED_IN: (b) => checkIn(b, me), CHECKED_OUT: (b) => checkOut(b, me), NO_SHOW: (b) => markNoShow(b, me),
  };
  const back = { CHECKED_IN: "CONFIRMED", CHECKED_OUT: "CHECKED_IN", NO_SHOW: "CONFIRMED" };
  const b = createManual({ ...guest, arrival: day(0), departure: day(3), guests: 1, roomId: dorm.id }, me);
  let checked = 0;
  for (const from of Object.keys(NEXT)) for (const [to, step] of Object.entries(steps)) {
    run("UPDATE bookings SET status=?, left_on=NULL, hold_until=? WHERE id=?", from, from === "REQUESTED" ? "2999-01-01T00:00:00.000Z" : null, b.id);
    const allowed = NEXT[from].includes(to) && back[from] !== to;
    if (allowed) assert.equal(step(byId(b.id)).status, to, `${from} to ${to}`);
    else { assert.throws(() => step(byId(b.id)), code("not_active"), `${from} to ${to}`); assert.equal(byId(b.id).status, from); }
    checked++;
  }
  assert.equal(checked, 48);
  for (const from of Object.keys(NEXT)) {
    run("UPDATE bookings SET status=?, left_on=NULL WHERE id=?", from, b.id);
    if (back[from]) assert.equal(undoStep(byId(b.id), me).status, back[from]);
    else assert.throws(() => undoStep(byId(b.id), me), code("not_active"));
  }
  run("UPDATE bookings SET status='CANCELLED' WHERE id=?", b.id);
});

test("check-in, check-out and no-show follow the dates, and free the nights left", () => {
  const today = { arrival: day(0), departure: day(6) };
  assert.throws(() => checkIn(sure(dates()), me), code("too_early"));
  assert.throws(() => markNoShow(sure(dates()), me), code("too_early"));
  const b = createManual({ ...guest, ...today, guests: 6, roomId: dorm.id }, me);
  checkIn(b, me);
  run("UPDATE bookings SET arrival=? WHERE id=?", day(-2), b.id); // arrived two days ago
  assert.equal(freeUnits(dorm, day(0), day(4)), 0);
  assert.equal(checkOut(b, me).left_on, day(0));
  assert.equal(freeUnits(dorm, day(0), day(4)), 6);
  const next = createManual({ ...guest, arrival: day(0), departure: day(2), guests: 1, roomId: dorm.id }, me);
  assert.throws(() => undo(b), code("unavailable")); // the beds have a new guest
  assert.equal(byId(b.id).status, "CHECKED_OUT");
  markNoShow(next, me);
  assert.equal(freeUnits(dorm, day(0), day(2)), 6);
  assert.equal(undo(b).status, "CHECKED_IN");
  assert.equal(freeUnits(dorm, day(0), day(4)), 0);
  cancelBooking(undo(b), { by: "house", reason: "Test" }, me);
});

test("a stay can move, grow, shrink or change room, and only new nights need to be free", () => {
  const d = dates();
  const b = sure({ ...d, guests: 4 });
  const other = sure({ arrival: d.departure, departure: day(at + 8), guests: 4 });
  assert.equal(change(b, { guests: 6 }).units, 6);
  const snapshot = JSON.stringify([byId(b.id), eventsOf(b.id)]);
  assert.throws(() => change(b, { departure: day(at + 5) }), code("unavailable"));
  assert.throws(() => changeStay(b, { arrival: other.arrival, departure: other.departure, expected: 1 }, me), code("unavailable"));
  assert.equal(JSON.stringify([byId(b.id), eventsOf(b.id)]), snapshot); // nothing changed
  const moved = change(b, { roomId: double.id, guests: 3 });
  assert.deepEqual([moved.room_id, moved.units, moved.total], [double.id, 2, 2 * 550 * 4]);
  assert.equal(free(dorm, d), 6);
  assert.equal(change(b, { arrival: day(at + 1) }).total, 2 * 550 * 3);
  assert.throws(() => changeStay(b, { departure: day(at + 3), expected: planChange(b, { departure: day(at + 3) }).row.total }, me), code("price_changed")); // an old screen
  const fresh = byId(b.id);
  assert.throws(() => planChange(fresh, { arrival: day(-1) }), code("past"));
  assert.throws(() => planChange(fresh, { departure: day(at) }), code("dates"));
  assert.throws(() => planChange(fresh, { guests: 0 }), code("guests"));
  assert.throws(() => planChange(fresh, { guests: 6 }), code("unavailable")); // three rooms needed, two exist
});

test("the price shown is the price saved, and old prices stay agreed", () => {
  const d = dates();
  const b = sure({ ...d, extras: [{ id: lesson.id, days: [day(at + 1), day(at + 4)], qty: 2 }] });
  assert.equal(b.total, 1440 + 1200);
  run("UPDATE rooms SET price=200 WHERE id=?", dorm.id);
  run("UPDATE activities SET price=999, active=0 WHERE id=?", lesson.id);
  try {
    assert.equal(byId(b.id).total, 2640); // a new price list never touches an existing booking
    assert.throws(() => changeStay(b, { departure: day(at + 3) }, me), code("price_changed"));
    const plan = planChange(b, { departure: day(at + 3) });
    assert.deepEqual([plan.row.total, plan.dropped.map((x) => x.day)], [200 * 2 * 3 + 600, [day(at + 4)]]); // new nights at today's price, the lesson as agreed
    const kept = change(b, { departure: day(at + 3), price: "keep" });
    assert.equal(kept.total, 2640);
    assert.equal(kept.lines.reduce((n, l) => n + l.amount, 0), 2640);
    assert.equal(kept.lines.at(-1).type, "adjust");
    assert.equal(change(b, { extras: [] }).total, 1200);
  } finally {
    run("UPDATE rooms SET price=180 WHERE id=?", dorm.id);
    run("UPDATE activities SET price=300, active=1 WHERE id=?", lesson.id);
  }
});

test("a promo code already granted survives its end date, but not a stay too short for it", () => {
  const promo = insert("promos", { code: "LONG", percent: 10, max_uses: 1, min_nights: 4, active: 1 });
  const b = sure({ ...dates(6), promo: "LONG" });
  assert.equal(b.total, 2160 - 216);
  assert.throws(() => ask({ ...dates(6), promo: "LONG" }), code("promo")); // used up
  run("UPDATE promos SET end='2020-01-01' WHERE id=?", promo);
  assert.equal(change(b, { departure: day(at - 12 + 5) }).total, 1800 - 180);
  const short = change(b, { departure: day(at - 12 + 3) });
  assert.deepEqual([short.total, short.promo], [1080, null]);
});

test("a cheaper stay shows what to give back, and takes no decision about money accepted above the total", () => {
  const b = sure(dates());
  recordPayment(b, { amount: 1440, method: "cash" }, me);
  assert.equal(change(b, { guests: 1 }).refund_due, 720);
  assert.equal(change(b, { guests: 2 }).refund_due, 0);
  recordPayment(b, { amount: 100, method: "cash", adjustment: "Tip for the team" }, me);
  assert.equal(change(b, { guests: 1 }).refund_due, 720);
  assert.equal(paymentsOf(b.id).length, 2); // no money line is ever written by a change
});

test("reasons are asked for, kept inside, and the history cannot be rewritten", async () => {
  const b = ask(dates());
  assert.throws(() => rejectBooking(b, {}, me), code("reason"));
  assert.throws(() => cancelBooking(b, { by: "house" }, me), code("reason"));
  rejectBooking(b, { reason: "Private event" }, me);
  assert.equal(byId(b.id).close_reason, "Private event");
  assert.match(get("SELECT subject FROM outbox ORDER BY id DESC").subject, /Nous ne pouvons pas accepter/);
  const page = await (await fetch(`${web.base}/api/bookings/${b.ref}?key=${b.token}`)).text();
  assert.ok(page.includes("REJECTED") && !page.includes("Private event"));
  assert.deepEqual(eventsOf(b.id).map((e) => [e.action, e.author]), [["rejected", me], ["created", "Guest"]]);
  assert.throws(() => run("DELETE FROM booking_events"), /never deleted/);
  assert.throws(() => run("UPDATE booking_events SET author='x'"), /never changed/);
});

test("back office: closing a room or dates that hold guests asks first", async () => {
  const d = dates();
  const b = sure({ ...d, roomId: double.id });
  const send = (method, url, body) => fetch(web.base + "/api/admin" + url, { method, headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) });
  const room = { ...double, photos: [], active: 0 };
  const no = await send("PUT", "/rooms/" + double.id, room);
  const why = await no.json();
  assert.deepEqual([no.status, why.error, why.bookings.some((x) => x.ref === b.ref)], [409, "has_bookings", true]);
  assert.equal((await send("PUT", "/rooms/" + double.id, { ...room, active: 1, units: 0.5 })).status, 400);
  assert.equal((await send("PUT", "/rooms/" + double.id, { ...room, force: true })).status, 200);
  const calendar = await (await fetch(`${web.base}/api/admin/calendar?from=${d.arrival}`, { headers: { cookie } })).json();
  assert.ok(calendar.rooms.some((r) => r.id === double.id && !r.active), "a closed room with guests stays in the calendar");
  assert.ok(calendar.bookings.some((x) => x.ref === b.ref));
  assert.throws(() => quote({ ...d, guests: 1, roomId: double.id }), code("room"));
  assert.equal(change(b, { departure: day(at + 5) }).departure, day(at + 5)); // the guest already in it can still be helped
  assert.equal((await send("PUT", "/rooms/" + double.id, { ...room, active: 1 })).status, 200);
  const block = { room_id: double.id, start: d.arrival, end: d.departure, units: 2, reason: "Paint" };
  assert.equal((await send("POST", "/blocks", block)).status, 409);
  assert.equal((await send("POST", "/blocks", { ...block, units: 1 })).status, 200); // one of the two is really free
  assert.equal((await send("POST", "/blocks", { ...block, units: 1, reason: "Forced", force: true })).status, 200);
  const today = await (await fetch(`${web.base}/api/admin/overview`, { headers: { cookie } })).json();
  assert.deepEqual([today.oversold.length, today.oversold[0].first], [1, d.arrival]);
  run("DELETE FROM blocks WHERE room_id=?", double.id);
});

test("back office: a change is previewed, saved and written down", async () => {
  const d = dates();
  const b = ask(d);
  const post = (action, body = {}) => web.post(`/api/admin/bookings/${b.id}/${action}`, body, { cookie });
  assert.deepEqual((await (await post("confirm")).json()).can, ["change", "cancel"]);
  assert.equal((await post("confirm")).status, 409);
  const plan = await (await post("preview", { departure: day(at + 6) })).json();
  assert.equal(plan.total, 2 * 180 * 6);
  assert.equal(byId(b.id).total, 1440); // looking changes nothing
  const saved = await (await post("change", { departure: day(at + 6), expected: plan.total, reason: "Asked by phone" })).json();
  assert.deepEqual([saved.total, saved.events[0].action, saved.events[0].data.total], [plan.total, "changed", [1440, plan.total]]);
  assert.match(get("SELECT subject FROM outbox ORDER BY id DESC").subject, /Votre réservation a changé/);
  await post("contact", { ...guest, phone: "+212611111111" });
  assert.deepEqual([byId(b.id).phone, eventsOf(b.id)[0].data], ["+212611111111", { fields: ["phone"] }]);
  assert.equal((await post("contact", { ...guest, email: "nope" })).status, 400);
  assert.equal((await post("destroy")).status, 404);
});
