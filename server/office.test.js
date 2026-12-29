import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { code, day, guest, serve } from "./test-setup.js";

const { all, get, insert, run, saveSetting, update } = await import("./db.js");
const { byId, createBooking, createManual, saveCheckin } = await import("./bookings.js");
const { cancelBooking, changeContact, changeStay, checkIn, checkOut, confirmBooking, markNoShow, movePlaces, planChange, undoStep } = await import("./lifecycle.js");
const { recordPayment, recordRefund } = await import("./payments.js");
const { guestsInPlaces, placesOf } = await import("./places.js");
const { purgeGuests } = await import("./guests.js");
const { monthEnd, monthStart, report } = await import("./reports.js");
const { addDays, todayHere } = await import("../shared/stay.js");

const me = "Tester";
const [dorm, double] = all("SELECT * FROM rooms ORDER BY id"); // 6 beds at 180, 2 rooms at 550
let web, owner, staff;
before(async () => { web = await serve(); [owner, staff] = [{ cookie: await web.as("OWNER") }, { cookie: await web.as("STAFF") }]; });
after(() => web.close());
const read = async (url, as = owner) => (await web.get("/api/admin" + url, as)).json();
const manual = (x) => createManual({ ...guest, guests: 1, roomId: dorm.id, ...x }, me);
/** Puts a stay in the past, which the normal way of booking refuses. */
const longAgo = (from, nights, x = {}) => {
  const b = manual({ arrival: day(300), departure: day(300 + nights), ...x });
  run("UPDATE bookings SET arrival=?, departure=? WHERE id=?", from, addDays(from, nights), b.id);
  return byId(b.id);
};
const empty = () => { for (const t of ["checkins", "booking_events", "payments"]) { run(`DROP TRIGGER IF EXISTS ${t}_never_deleted`); run(`DELETE FROM ${t}`); } run("DELETE FROM bookings"); run("DELETE FROM guests"); run("UPDATE places SET state='READY'"); };

test("the report: value, money and nights, worked out by hand", () => {
  empty();
  // A stay across two months, a cancelled one, a no-show, a stay on Airbnb, and one after the period.
  const a = longAgo("2025-01-30", 4, { guests: 2 }); // 2 beds, 4 nights, 1440
  update("bookings", a.id, { status: "CHECKED_OUT" });
  recordPayment(byId(a.id), { amount: 1000, method: "cash", paidOn: "2025-01-30" }, me);
  recordPayment(byId(a.id), { amount: 300, method: "transfer", paidOn: "2025-02-02" }, me);
  const c = longAgo("2025-02-10", 4, { roomId: double.id }); // 1 room, 4 nights, 2200
  recordPayment(byId(c.id), { amount: 500, method: "cash", paidOn: "2025-02-01" }, me);
  cancelBooking(byId(c.id), { by: "house", refund: 200, reason: "Storm" }, me);
  recordRefund(byId(c.id), { amount: 200, method: "cash", paidOn: "2025-02-05" }, me);
  const n = longAgo("2025-02-20", 5); // 1 bed, given back after the first night
  update("bookings", n.id, { status: "NO_SHOW", left_on: "2025-02-21" });
  longAgo("2025-03-01", 4);
  const feed = insert("feeds", { room_id: dorm.id, channel: "Airbnb", url: "", units: 1, token: "r" });
  insert("blocks", { room_id: dorm.id, start: "2025-02-26", end: "2025-03-02", units: 3, reason: "Airbnb", feed_id: feed });

  const r = report("2025-01-01", "2025-02-28");
  assert.deepEqual([r.stays, r.guests, r.value, r.owed], [1, 2, 1440, 140]);
  assert.deepEqual([r.received, r.refunded], [1800, 200]);
  assert.deepEqual([r.nights, r.outside, r.capacity], [2 * 4 + 1, 3 * 3, 8 * 59]);
  const pick = (m) => [m.month, m.value, m.received, m.refunded, m.nights, m.outside, m.capacity];
  assert.deepEqual(r.months.map(pick), [["2025-01", 1440, 1000, 0, 4, 0, 8 * 31], ["2025-02", 0, 800, 200, 5, 9, 8 * 28]]);
  assert.deepEqual(r.methods, [{ method: "cash", amount: 1300 }, { method: "transfer", amount: 300 }]);
  assert.deepEqual(r.rooms.map((x) => [x.id, x.value, x.received, x.refunded, x.nights]), [[dorm.id, 1440, 1300, 0, 9], [double.id, 0, 500, 200, 0]]);
  for (const key of ["stays", "value", "received", "refunded", "nights", "outside"]) for (const part of ["months", "rooms"]) assert.equal(r[part].reduce((x, m) => x + m[key], 0), r[key], `${key} by ${part}`);
  assert.equal(report("2025-02-28", "2025-02-28").outside, 3); // one single day
  assert.throws(() => report("2025-02-01", "2025-01-01"), code("dates"));
  assert.throws(() => report("2000-01-01", "2025-01-01"), code("period"));
  assert.deepEqual([monthStart("2028-02-10"), monthEnd("2028-02-10"), monthEnd("2027-12-31"), monthEnd("2027-01-31")], ["2028-02-01", "2028-02-29", "2027-12-31", "2027-01-31"]);
  run("DELETE FROM blocks WHERE feed_id=?", feed);
});

test("the dashboard counts what is really there", async () => {
  empty();
  const today = todayHere();
  const inHouse = checkIn(manual({ arrival: today, departure: day(3), guests: 2 }), me); // 1080
  recordPayment(inHouse, { amount: 80, method: "cash" }, me);
  const expected = manual({ arrival: today, departure: day(2), roomId: double.id }); // 1100, nothing paid
  const left = checkOut(checkIn(manual({ arrival: today, departure: day(1) }), me), me); // 180, left without paying
  const asked = createBooking({ ...guest, arrival: day(20), departure: day(24), guests: 1, profile: "international", roomId: dorm.id });
  const gone = manual({ arrival: day(5), departure: day(6) });
  cancelBooking(gone, { by: "house", reason: "Test" }, me);
  const o = await read("/overview");
  assert.deepEqual([o.requests.map((b) => b.id), o.arriving.map((b) => b.id), o.confirmed, o.inHouse], [[asked.id], [expected.id], 1, 2]);
  assert.deepEqual(o.tonight.map((r) => [r.id, r.free, r.units]), [[dorm.id, 4, 6], [double.id, 1, 2]]); // the one who left gave the bed back
  assert.deepEqual([o.owed, o.owing[0].id], [{ count: 3, amount: 1000 + 1100 + 180, unpaid: 2 }, left.id]);
  assert.equal(o.occupancy[0].share, 3 / 8);
  assert.deepEqual([o.month.value, o.month.received], [1080 + 1100 + 180, 80]);
  assert.equal((await read("/overview", staff)).month, null); // the team does not see the turnover
  // The list behind "still to be paid", and the movements at the top of the calendar.
  const owing = await read("/bookings?payment=OWING");
  assert.deepEqual([owing.total, owing.rows.reduce((n, b) => n + b.balance, 0)], [o.owed.count, o.owed.amount]);
  const { moves } = await read("/calendar?from=" + today, staff);
  assert.deepEqual([moves.arrivals.length, moves.arrivals.slice(0, 4), moves.departures.slice(0, 4)], [28, [2 + 1 + 1, 0, 0, 0], [1, 0, 1, 2]]); // the third guest left today
});

test("the list of bookings: search, filters, order and pages", async () => {
  empty();
  const made = [];
  for (let i = 0; i < 30; i++) made.push(manual({ arrival: day(30 + i * 4), departure: day(32 + i * 4), name: i === 3 ? "Élodie Ünal" : `Guest ${String(i).padStart(2, "0")}`, email: i === 4 ? "Under_score@example.test" : "", phone: i === 5 ? "+212 6 98-76-54-32" : `06000000${10 + i}`, roomId: i % 2 ? double.id : dorm.id }));
  const list = (q = "") => read("/bookings?" + q);
  const first = await list();
  assert.deepEqual([first.total, first.pages, first.rows.length, first.rows[0].id], [30, 2, 25, made[29].id]);
  assert.deepEqual((await list("page=2")).rows.map((b) => b.id), made.slice(0, 5).reverse().map((b) => b.id));
  assert.equal((await list("page=99")).page, 2);
  assert.equal(new Set([...first.rows, ...(await list("page=2")).rows].map((b) => b.id)).size, 30);
  const found = async (q) => (await list("q=" + encodeURIComponent(q))).rows.map((b) => b.id);
  assert.deepEqual(await found("elodie"), [made[3].id]);
  assert.deepEqual(await found("UNAL"), [made[3].id]);
  assert.deepEqual(await found("under_score"), [made[4].id]);
  assert.deepEqual(await found("0698765432"), [made[5].id]);
  assert.deepEqual(await found("+212698765"), [made[5].id]);
  assert.deepEqual(await found(made[7].ref.toLowerCase()), [made[7].id]);
  assert.deepEqual(await found("%"), []); // an ordinary character, not "everything"
  assert.equal((await list("room=" + double.id)).total, 15);
  assert.deepEqual((await list(`from=${day(34)}&to=${day(38)}`)).rows.map((b) => b.id).sort(), [made[1].id, made[2].id].sort());
  recordPayment(made[0], { amount: made[0].total, method: "cash" }, me);
  assert.deepEqual((await list("payment=FULLY_PAID")).rows.map((b) => b.id), [made[0].id]);
  assert.equal((await list("status=CANCELLED")).total, 0);
  assert.equal((await list("sort=name&order=asc")).rows[0].name, "Élodie Ünal");
  assert.equal((await list("sort=balance&order=asc")).rows[0].id, made[0].id);
  assert.equal((await list("sort=token;DROP&order=x")).rows[0].id, made[29].id);
  assert.ok(first.rows.every((b) => b.token === undefined && b.asked_from === undefined));
});

test("numbered beds: given on arrival, never to two guests, to clean on departure", async () => {
  empty();
  const today = { arrival: day(0), departure: day(3) };
  const beds = placesOf(dorm.id).map((p) => p.id);
  assert.equal(beds.length, 6);
  const [a, b] = [manual({ ...today, guests: 2 }), manual({ ...today, guests: 1 })];
  assert.deepEqual(checkIn(a, me, { places: beds.slice(0, 2) }).places, beds.slice(0, 2));
  assert.throws(() => checkIn(b, me, { places: [beds[1]] }), code("places")); // taken
  assert.throws(() => checkIn(b, me, { places: beds.slice(2, 4) }), code("places")); // more beds than guests
  assert.throws(() => checkIn(b, me, { places: [placesOf(double.id)[0].id] }), code("places")); // another room
  assert.equal(byId(b.id).status, "CONFIRMED");
  checkIn(b, me); // numbers are optional
  movePlaces(b, { places: [beds[2]] }, me);
  assert.throws(() => movePlaces(b, { places: [beds[0]] }, me), code("places"));
  movePlaces(b, { places: [beds[3]] }, me);
  const state = () => placesOf(dorm.id).map((p) => (p.state === "TO_CLEAN" ? "x" : "-")).join("");
  assert.equal(state(), "--x---"); // the bed left behind
  checkOut(a, me);
  assert.equal(state(), "xxx---");
  const next = checkIn(manual({ ...today, guests: 1 }), me, { places: [beds[0]] });
  assert.deepEqual(undoStep(byId(a.id), me).places, []); // back, but the bed has a new guest
  assert.deepEqual(undoStep(next, me).places, []);
  assert.equal(guestsInPlaces()[beds[0]], undefined);
  // Two guests become one, then the stay moves to a private room: what they leave has to be cleaned.
  run("UPDATE places SET state='READY'");
  movePlaces(a, { places: beds.slice(0, 2) }, me);
  const change = (x) => { const now = byId(a.id); return changeStay(now, { ...x, expected: planChange(now, x).row.total }, me); };
  assert.deepEqual(change({ guests: 1 }).places, [beds[0]]);
  assert.equal(state(), "-x----");
  assert.deepEqual(change({ roomId: double.id }).places, []);
  assert.equal(state(), "xx----");

  const rooms = await read("/board", staff);
  assert.deepEqual(rooms[0].places.map((p) => p.guest?.id ?? 0), [0, 0, 0, b.id, 0, 0]);
  const put = (id, body, as = staff) => web.put("/api/admin/places/" + id, body, as);
  assert.equal((await put(beds[0], { state: "READY", note: "New sheets" })).status, 200);
  assert.deepEqual(Object.values(get("SELECT state, note, author FROM places WHERE id=?", beds[0])), ["READY", "New sheets", "Test staff"]);
  assert.equal((await put(beds[0], { state: "GONE" })).status, 400);
  assert.equal((await put(beds[0], { label: "Window" })).status, 403);
  assert.equal((await put(beds[0], { label: "Window" }, owner)).status, 200);
  assert.equal((await put(beds[1], { label: "Window" }, owner)).status, 409);
  // The number of places follows the room, but nobody is thrown out of bed.
  update("rooms", dorm.id, { units: 3 });
  assert.deepEqual(placesOf(dorm.id).map((p) => p.id), [...beds.slice(0, 3), beds[3]]);
  checkOut(b, me);
  assert.equal(placesOf(dorm.id).length, 3);
  update("rooms", dorm.id, { units: 6 });
  assert.equal(placesOf(dorm.id).length, 6);
});

test("guests: one person for several stays, and a stranger changes nothing", async () => {
  empty();
  const nora = { name: "Nora", email: "nora@example.test", phone: "0612345678" };
  const one = manual({ arrival: day(10), departure: day(11), ...nora });
  const two = createBooking({ ...guest, ...nora, name: "Somebody else", email: "NORA@example.test", phone: "0699999999", arrival: day(40), departure: day(44), guests: 1, profile: "international", roomId: dorm.id });
  const desk = manual({ arrival: day(12), departure: day(13), name: "Nora N.", email: "", phone: "+212 612 345 678" });
  const spouse = manual({ arrival: day(14), departure: day(15), name: "Sami", email: "sami@example.test", phone: nora.phone });
  const friend = manual({ arrival: day(16), departure: day(17), name: "Omar", email: "", phone: nora.phone });
  const id = byId(one.id).guest_id;
  assert.ok(![id, byId(spouse.id).guest_id].includes(byId(friend.id).guest_id)); // same phone, someone else
  run("DELETE FROM booking_events WHERE booking_id=?", friend.id); run("DELETE FROM bookings WHERE id=?", friend.id);
  assert.deepEqual([byId(two.id).guest_id, byId(desk.id).guest_id], [id, id]);
  assert.notEqual(byId(spouse.id).guest_id, id);
  assert.deepEqual(Object.values(get("SELECT name, email, phone FROM guests WHERE id=?", id)), ["Nora", "nora@example.test", "0612345678"]);
  const list = await read("/guests?q=nora", staff);
  assert.deepEqual([list.total, list.rows[0].bookings, list.rows[0].stays, list.rows[0].latest], [1, 3, 2, day(40)]);
  assert.equal((await read("/guests", staff)).total, 2);
  assert.equal((await web.post(`/api/admin/guests/${id}/note`, { note: "Left-handed board" }, staff)).status, 200);
  const card = await read("/guests/" + id, staff);
  assert.deepEqual([card.note, card.bookings.map((b) => b.id)], ["Left-handed board", [two.id, desk.id, one.id]]);
  changeContact(byId(spouse.id), { ...spouse, email: "sami@new.test" }, me); // his only stay: his record follows
  assert.equal(get("SELECT email FROM guests WHERE id=?", byId(spouse.id).guest_id).email, "sami@new.test");
  changeContact(byId(spouse.id), { ...spouse, email: nora.email }, me); // it was Nora after all
  assert.equal(byId(spouse.id).guest_id, id);
  assert.equal((await read("/guests")).total, 1);
});

test("erasing a person keeps the accounts and nothing else", async () => {
  empty();
  const who = { name: "Private Person", email: "private@example.test", phone: "0655555555", notes: "Allergic to nuts" };
  const b = manual({ ...who, arrival: day(0), departure: day(2) });
  const { guest_id: id } = byId(b.id);
  const erase = (as = owner) => web.post(`/api/admin/guests/${id}/erase`, {}, as);
  const answer = async () => { const r = await erase(); return [r.status, (await r.json()).error]; };
  assert.deepEqual(await answer(), [409, "guest_expected"]);
  saveSetting("onlineCheckin", true);
  saveCheckin(b, [{ name: who.name, birth: "1990-01-01", nationality: "MA", documentNumber: "passport no. 1" }]);
  recordPayment(checkIn(b, me), { amount: 300, method: "cash" }, me);
  checkOut(b, me);
  insert("messages", { created: new Date().toISOString(), subject: "Hi", email: who.email, fields: { Name: who.name } });
  insert("outbox", { created: new Date().toISOString(), recipient: "house@example.test", reply_to: null, subject: `Request ${b.ref}`, html: `<p>${who.name} ${who.phone} ${b.ref}</p>` });
  assert.equal((await erase(staff)).status, 403);
  assert.equal((await erase()).status, 200);
  const everything = JSON.stringify(["bookings", "guests", "checkins", "messages", "outbox", "activity", "booking_events", "payments"].map((t) => all(`SELECT * FROM ${t}`)));
  for (const secret of [who.name, who.email, who.phone, who.notes, "passport no. 1"]) assert.ok(!everything.includes(secret), secret);
  assert.deepEqual([byId(b.id).total, byId(b.id).paid, byId(b.id).name], [360, 300, "Client effacé"]);
  assert.equal((await web.get(`/api/bookings/${b.ref}?key=${b.token}`)).status, 404); // the guest's private link is dead too

  // Only after the number of years the house has chosen, and never with a refund still to make.
  const old = longAgo("2020-01-01", 2, { name: "Old Guest", phone: "0611111111" });
  update("bookings", old.id, { status: "CHECKED_OUT" });
  const kept = longAgo("2020-02-01", 2, { name: "Waiting Refund", phone: "0622222222" });
  recordPayment(kept, { amount: 100, method: "cash", paidOn: "2020-01-15" }, me);
  cancelBooking(kept, { by: "house", refund: 100, reason: "Test" }, me);
  purgeGuests();
  assert.equal(byId(old.id).name, "Old Guest");
  saveSetting("guestYears", 5);
  purgeGuests();
  assert.deepEqual([byId(old.id).name, byId(kept.id).name], ["Client effacé", "Waiting Refund"]);
  saveSetting("guestYears", 0);
});

test("rooms keep what they offer, and maintenance is told apart from other closures", async () => {
  const room = { ...double, photos: [], facilities: ["wifi", "seaview", "<script>", "constructor"] };
  await web.put("/api/admin/rooms/" + double.id, room, owner);
  const site = await (await web.get("/api/site")).json();
  assert.deepEqual(site.rooms.find((r) => r.id === double.id).facilities, ["wifi", "seaview"]);
  await web.post("/api/admin/blocks", { room_id: double.id, start: day(400), end: day(401), units: 1, kind: "maintenance", reason: "Paint" }, staff);
  assert.equal((await read(`/calendar?from=${day(395)}`, staff)).blocks.at(-1).kind, "maintenance");
  run("DELETE FROM blocks WHERE reason='Paint'");
});

test("wrong e-mail addresses are refused at the desk, and a no-show frees the bed", () => {
  empty();
  assert.throws(() => manual({ arrival: day(3), departure: day(4), email: "nora@" }), code("email"));
  const b = manual({ arrival: day(0), departure: day(3) });
  assert.equal(markNoShow(b, me).left_on, day(0));
  assert.equal(confirmBooking(createBooking({ ...guest, arrival: day(50), departure: day(54), guests: 6, profile: "international", roomId: dorm.id }), me).status, "CONFIRMED");
});
