import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { code, day, guest, PASSWORD, serve } from "./test-setup.js";

const { all, db, get, insert, run, saveSetting, update } = await import("./db.js");
const { byId, createBooking, createManual, saveCheckin } = await import("./bookings.js");
const { checkIn, confirmBooking } = await import("./lifecycle.js");
const { addPerson, changePerson, hashPassword, people, purgeSessions, signIn, userOf } = await import("./accounts.js");
const { adminRouter } = await import("./admin.js");
const { purgeActivity } = await import("./history.js");
const { ROLES } = await import("./roles.js");
const { disguise } = await import("./vault.js");

const me = "Tester";
const [dorm] = all("SELECT * FROM rooms ORDER BY id");
const cookies = {};
let web;
before(async () => { web = await serve(); for (const role of Object.keys(ROLES)) cookies[role] = await web.as(role); });
after(() => web.close());
const call = (method, url, role, body) => fetch(web.base + "/api/admin" + url, { method, headers: { "Content-Type": "application/json", ...(role && { cookie: cookies[role] }) }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
const outcome = async (r) => [r.status, (await r.json()).error];

test("every back-office route: refused without an account, and for each role without its permission", async () => {
  const routes = adminRouter().declared;
  assert.ok(routes.length > 50, `only ${routes.length} routes found`);
  let checked = 0;
  for (const [method, address, permission] of routes) {
    assert.ok(ROLES.OWNER.includes(permission), `${address} names an unknown permission: ${permission}`);
    const url = address.replace(/:\w+/g, "999999"); // nothing has this number, so allowed calls change nothing
    const label = `${method} ${address}`;
    assert.deepEqual(await outcome(await call(method.toUpperCase(), url)), [401, "signed_out"], label);
    for (const role of Object.keys(ROLES)) {
      if (!ROLES[role].includes(permission)) assert.deepEqual(await outcome(await call(method.toUpperCase(), url, role)), [403, "forbidden"], `${label} as ${role}`);
      else if (method === "get" && !address.includes("backup")) assert.notEqual((await call("GET", url, role)).status, 403, `${label} as ${role}`);
      else continue;
      checked++;
    }
  }
  assert.ok(checked > 80, `only ${checked} combinations checked`);
});

test("each role holds exactly the permissions agreed for it", () => {
  assert.deepEqual(ROLES.STAFF, ["desk"]);
  assert.deepEqual(ROLES.ADMIN, ["desk", "money", "identity", "house", "reports", "settings"]);
  assert.deepEqual(ROLES.OWNER, [...ROLES.ADMIN, "owner"]);
  const needs = Object.fromEntries(adminRouter().declared.map(([m, a, p]) => [`${m} ${a}`, p]));
  for (const [route, permission] of Object.entries({
    "get /people": "owner", "post /people": "owner", "get /activity": "owner", "get /backup": "owner", "get /export/backup.tar.gz": "owner", "put /mode": "owner",
    "put /settings": "settings", "get /outbox": "settings", "post /feeds": "settings", "get /export/payments.csv": "reports", "get /export/bookings.csv": "reports",
    "post /bookings/:id/refund": "money", "post /bookings/:id/correct": "money", "put /rooms/:id": "house", "post /promos": "house", "post /photos": "house", "post /bookings/:id/payment": "desk",
  })) assert.equal(needs[route], permission, route);
});

test("the team can record a payment, but not decide about money", async () => {
  const b = createManual({ ...guest, arrival: day(40), departure: day(44), guests: 1, roomId: dorm.id }, me);
  const post = (role, action, body) => call("POST", `/bookings/${b.id}/${action}`, role, body);
  const allowed = async () => (await (await call("GET", `/bookings/${b.id}`, "STAFF")).json()).can;
  assert.deepEqual(await allowed(), ["change", "cancel"]);
  assert.equal((await post("STAFF", "payment", { amount: 100, method: "cash" })).status, 200);
  assert.deepEqual(await outcome(await post("STAFF", "payment", { amount: 5000, method: "cash" })), [409, "over_total"]);
  assert.deepEqual(await outcome(await post("STAFF", "payment", { amount: 5000, method: "cash", adjustment: "Because" })), [403, "forbidden"]);
  assert.deepEqual(await outcome(await post("STAFF", "cancel", { reason: "Asked by phone", refund: 100 })), [403, "forbidden"]);
  assert.deepEqual(await allowed(), ["change"]);
  for (const action of ["preview", "change"]) assert.deepEqual(await outcome(await post("STAFF", action, { departure: day(43), price: "keep" })), [403, "forbidden"], action);
  assert.equal(byId(b.id).status, "CONFIRMED");
  assert.equal((await post("ADMIN", "cancel", { reason: "Asked by phone", refund: 100 })).status, 200);
  assert.deepEqual(all("SELECT author, action FROM booking_events WHERE booking_id=? ORDER BY id", b.id).map((e) => `${e.action} ${e.author}`), ["created Tester", "payment Test staff", "cancelled Test admin"]);
  assert.equal(get("SELECT author FROM payments WHERE booking_id=?", b.id).author, "Test staff");
});

test("identity details are encrypted, and the team sees them only while they are needed", async () => {
  const soon = createManual({ ...guest, arrival: day(50), departure: day(54), guests: 1, roomId: dorm.id }, me);
  const here = createManual({ ...guest, arrival: day(0), departure: day(3), guests: 1, roomId: dorm.id }, me);
  const papers = [{ name: "Test Guest", birth: "1990-01-01", nationality: "MA", documentType: "CIN", documentNumber: "SECRET-991", residence: "Agadir" }];
  assert.throws(() => saveCheckin(here, papers), { code: "closed" }); // until the house opens the form
  saveSetting("onlineCheckin", true);
  for (const b of [soon, here]) saveCheckin(b, papers);
  assert.ok(!JSON.stringify(all("SELECT * FROM checkins")).includes("SECRET-991"));
  const open = (b, role) => call("GET", `/bookings/${b.id}/identity`, role);
  const number = async (r) => (await r.json()).guests[0].documentNumber;
  assert.deepEqual(await outcome(await open(soon, "STAFF")), [403, "forbidden"]);
  assert.equal((await (await call("GET", `/bookings/${soon.id}`, "STAFF")).json()).checkin.open, false);
  assert.equal(await number(await open(soon, "ADMIN")), "SECRET-991");
  assert.equal(await number(await open(here, "STAFF")), "SECRET-991");
  checkIn(here, me);
  assert.equal((await open(here, "STAFF")).status, 200);
  assert.equal((await call("POST", `/bookings/${here.id}/checkout`, "STAFF")).status, 200);
  assert.equal((await open(here, "STAFF")).status, 403);
  assert.deepEqual(all("SELECT author, data FROM activity WHERE action='identity_seen' ORDER BY id").map((x) => `${x.author} ${x.data.ref}`), [`Test admin ${soon.ref}`, `Test staff ${here.ref}`, `Test staff ${here.ref}`]);
  run("UPDATE checkins SET data=(SELECT data FROM checkins WHERE booking_id=?) WHERE booking_id=?", here.id, soon.id); // moved to another booking
  assert.deepEqual(await outcome(await open(soon, "OWNER")), [409, "unreadable"]);
});

test("signing out, closing an account, a new role or a long pause end the session", async () => {
  const session = async (cookie) => (await (await web.get("/api/admin/session", { cookie })).json()).user?.role ?? null;
  const copied = await web.as("ADMIN");
  assert.equal(await session(copied), "ADMIN");
  await web.post("/api/admin/logout", {}, { cookie: copied });
  assert.equal(await session(copied), null);
  const { id } = get("SELECT id FROM users WHERE login='staff'");
  const person = (x) => ({ name: "Test staff", role: "STAFF", active: 1, ...x });
  for (const change of [{ role: "ADMIN" }, { active: 0 }]) {
    const cookie = await web.as("STAFF");
    changePerson(id, person(change), me);
    assert.equal(await session(cookie), null);
    changePerson(id, person(), me);
  }
  for (const [column, value] of [["expires", "2020-01-01T00:00:00.000Z"], ["seen", new Date(Date.now() - 5 * 36e5).toISOString()]]) {
    const cookie = await web.as("STAFF");
    run(`UPDATE sessions SET ${column}=? WHERE rowid=(SELECT MAX(rowid) FROM sessions)`, value);
    assert.equal(await session(cookie), null, column);
  }
  purgeSessions();
  assert.equal(get("SELECT COUNT(*) n FROM sessions WHERE expires<'2021'").n, 0);
  cookies.STAFF = await web.as("STAFF");
  assert.ok(!all("SELECT id FROM sessions").some((s) => Object.values(cookies).some((c) => c.includes(s.id))), "a usable cookie can be read in the database");
});

test("a temporary password opens nothing until it is replaced", async () => {
  const made = await (await call("POST", "/people", "OWNER", { login: "Nadia", name: "Nadia B", role: "STAFF" })).json();
  assert.match(made.password, /^([a-z2-9]{4}-){3}[a-z2-9]{4}$/);
  assert.ok(!JSON.stringify(made.people).includes("scrypt"));
  const login = await web.post("/api/admin/login", { login: "nadia", password: made.password });
  const sent = login.headers.get("set-cookie");
  for (const part of [/HttpOnly/, /Secure/, /SameSite=Strict/, /Path=\/api\/admin/]) assert.match(sent, part);
  const headers = { cookie: sent.split(";")[0] };
  assert.deepEqual(await outcome(await web.get("/api/admin/overview", headers)), [403, "choose_password"]);
  const change = async (next, current = made.password) => outcome(await web.post("/api/admin/password", { current, next }, headers));
  assert.deepEqual(await change("short"), [400, "password_length"]);
  assert.deepEqual(await change("nadia-is-the-best"), [400, "password_weak"]);
  assert.deepEqual(await change("motdepasse2027!"), [400, "password_weak"]);
  assert.deepEqual(await change("green ladder window", "not-this-one"), [400, "current_password"]);
  run("DELETE FROM sign_in_tries");
  assert.equal((await change("green ladder window"))[0], 200);
  assert.equal((await web.get("/api/admin/overview", headers)).status, 200);
  assert.equal((await web.post("/api/admin/login", { login: "nadia", password: made.password })).status, 401);
  const { id } = get("SELECT id FROM users WHERE login='nadia'");
  const again = await (await call("POST", `/people/${id}/password`, "OWNER")).json();
  assert.equal((await web.get("/api/admin/overview", headers)).status, 401); // signed out everywhere
  update("users", id, { temporary_until: "2020-01-01T00:00:00.000Z" });
  await assert.rejects(signIn({ login: "nadia", password: again.password }, "10.0.0.9"), code("temporary_expired"));
});

test("the last owner cannot be removed, names stay distinct, and bad accounts are refused", async () => {
  const owner = people().find((p) => p.login === "owner");
  for (const x of [{ role: "ADMIN", active: 1 }, { role: "OWNER", active: 0 }]) assert.throws(() => changePerson(owner.id, { name: owner.name, ...x }, me), code("last_owner"));
  await assert.rejects(addPerson({ login: "other", name: "test OWNER", role: "STAFF" }, me), code("name_used"));
  await assert.rejects(addPerson({ login: "owner", name: "Someone", role: "STAFF" }, me), code("login_used"));
  for (const x of [{ login: "a b" }, { login: "" }, { role: "BOSS" }, { role: "constructor" }, { role: ["OWNER"] }, { name: "" }]) await assert.rejects(addPerson({ login: "someone", name: "Someone", role: "STAFF", ...x }, me), code("invalid"));
});

test("guessing a password stops after a few tries, even all at once or from many addresses", async () => {
  run("DELETE FROM sign_in_tries");
  const good = { login: "admin", password: PASSWORD };
  const before = (n, row) => { for (let i = 0; i < n; i++) insert("sign_in_tries", { at: new Date().toISOString(), ...row(i) }); };
  const wrong = (login, from) => signIn({ login, password: "wrong" }, from).catch((e) => e.code);
  const burst = await Promise.all(Array.from({ length: 8 }, () => wrong("admin", "1.1.1.1")));
  assert.deepEqual(burst.sort(), [...Array(5).fill("password"), ...Array(3).fill("too_many")]);
  await assert.rejects(signIn(good, "1.1.1.1"), code("too_many"));
  assert.ok(await signIn(good, "2.2.2.2")); // the real person elsewhere is not locked out
  assert.ok(get("SELECT COUNT(*) n FROM sign_in_tries").n >= 5, "tries are kept in the database, so a restart does not clear them");
  assert.ok(!JSON.stringify(all("SELECT * FROM sign_in_tries")).includes("1.1.1.1"), "addresses are not stored in clear");
  run("DELETE FROM sign_in_tries"); // one address trying many names
  before(19, (i) => ({ login: "name" + i, address: disguise("3.3.3.3") }));
  assert.deepEqual([await wrong("name19", "3.3.3.3"), await wrong("name20", "3.3.3.3")], ["password", "too_many"]);
  run("DELETE FROM sign_in_tries"); // many addresses trying one name
  before(50, (i) => ({ login: "admin", address: "x" + i }));
  assert.equal(await wrong("admin", "4.4.4.4"), "too_many");
  run("DELETE FROM sign_in_tries");
  for (const odd of [{}, { login: {}, password: {} }, { login: "admin", password: null }, { login: "admin", password: [PASSWORD] }]) await assert.rejects(signIn(odd, "5.5.5.5"), code("password"));
  run("DELETE FROM sign_in_tries");
});

test("passwords are hashed with their own salt, and an unknown name takes as long as a wrong password", async () => {
  const hashes = all("SELECT password FROM users").map((u) => u.password);
  assert.ok(hashes.every((h) => h.startsWith("scrypt$32768$8$3$")));
  assert.notEqual(await hashPassword(PASSWORD), await hashPassword(PASSWORD));
  const time = async (login) => { const t = performance.now(); await signIn({ login, password: "wrong" }, "6.6.6.6").catch(() => {}); return performance.now() - t; };
  const [known, unknown] = [await time("admin"), await time("nobody-here")];
  assert.ok(unknown > known / 3, `unknown ${unknown} ms, known ${known} ms`);
  run("DELETE FROM sign_in_tries");
});

test("what is done is written down, without secrets, and cannot be rewritten", async () => {
  assert.equal((await call("PUT", "/settings", "ADMIN", { euroRate: 11, phone: "0528000000" })).status, 200);
  assert.equal((await call("POST", "/seasons", "ADMIN", { name: "Peak", start: day(300), end: day(310), percent: 10 })).status, 200);
  const list = await (await call("GET", "/activity", "OWNER")).json();
  assert.deepEqual(list[0].data, { table: "seasons", title: "Peak", start: day(300), end: day(310) });
  assert.deepEqual([list[1].author, list[1].action, list[1].data], ["Test admin", "settings_changed", { fields: ["euroRate", "phone"] }]);
  assert.ok(!/scrypt|correct horse|0528000000/.test(JSON.stringify(list)));
  assert.throws(() => db.exec("UPDATE activity SET author='x'"), /never changed/);
  assert.throws(() => db.exec("DELETE FROM activity"), /one year/);
  run("INSERT INTO activity (at, author, action) VALUES ('2020-01-01T00:00:00.000Z','x','y')");
  purgeActivity();
  assert.equal(get("SELECT COUNT(*) n FROM activity WHERE author='x'").n, 0);
});

test("a request that is answered forgets where it came from", () => {
  const b = createBooking({ ...guest, arrival: day(60), departure: day(64), guests: 1, roomId: dorm.id }, { address: "7.7.7.7" });
  const from = () => get("SELECT asked_from FROM bookings WHERE id=?", b.id).asked_from;
  assert.ok(from() && !from().includes("7.7"));
  confirmBooking(b, me);
  assert.equal(from(), null);
  assert.equal(userOf(""), null);
});
