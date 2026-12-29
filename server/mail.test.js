// Sends real messages to a small mail server written here, which can refuse, break down and recover.
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { after, before, beforeEach, mock, test } from "node:test";
import { code, day, guest, serve } from "./test-setup.js";

const inbox = []; // { to, id, text }: everything the mail server accepted
let mood = "ok"; // ok | down | password | busy | full | lost (takes the message, then the line drops)
const smtp = createServer((socket) => {
  if (mood === "down") return socket.destroy();
  let to = "", data = null, buffer = "";
  const say = (line) => socket.write(line + "\r\n");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (let at; (at = buffer.indexOf("\r\n")) >= 0;) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 2);
      if (data !== null) {
        if (line !== ".") { data += line + "\n"; continue; }
        const [head] = data.split("\n\n"), text = data.slice(head.length).replace(/=\n/g, "");
        data = null;
        if (mood === "full") { say("550 5.4.5 Daily sending limit reached"); continue; }
        inbox.push({ to, id: head.match(/^Message-ID: (.*)$/im)[1], text });
        if (mood === "lost") { socket.destroy(); return; }
        say("250 Accepted");
      } else if (/^EHLO/i.test(line)) { say("250-test"); say("250 AUTH PLAIN"); }
      else if (/^AUTH/i.test(line)) say(mood === "password" ? "535 5.7.8 Wrong password" : "235 Welcome");
      else if (/^MAIL/i.test(line)) say("250 OK");
      else if (/^RCPT/i.test(line)) { to = line.match(/<(.*)>/)[1]; say(to.startsWith("nobody") ? "550 5.1.1 No such person" : mood === "busy" ? "451 Try later" : "250 OK"); }
      else if (/^DATA/i.test(line)) { data = ""; say("354 Go on"); }
      else say("221 Bye");
    }
  });
  return say("220 Test mail server");
});
await new Promise((r) => { smtp.listen(0, "127.0.0.1", r); });
Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port), SMTP_USER: "house", SMTP_PASS: "secret", SMTP_FROM: "house@example.test" });

const { all, get, insert, run, saveSetting, update } = await import("./db.js");
const { byId, createBooking, createManual } = await import("./bookings.js");
const { cancelBooking, changeStay, confirmBooking, planChange, rejectBooking } = await import("./lifecycle.js");
const { flushMail, mailStatus, purgeMail, queueMail, sendReminders } = await import("./mail.js");
const { lateFeeds, syncFeeds } = await import("./ical.js");
const { wavesAllowed } = await import("./site.js");
const { env } = await import("./env.js");

const me = "Tester", MINUTE = 6e4, HOUR = 60 * MINUTE;
const room = get("SELECT * FROM rooms ORDER BY id");
let web, count = 0;
/** Signs in again each time: these tests let days go by, and a session lasts twelve hours. */
const signIn = async () => ({ cookie: await web.as("STAFF") });
const wait = (ms) => mock.timers.tick(ms);
const write = (to = `person${++count}@example.test`) => { queueMail({ to, subject: "Hello", html: "<p>Hello</p>" }); return to; };
const got = (to) => inbox.filter((m) => m.to === to);
/** Moves on to the next time the clock shows this hour (UTC; Morocco is the same or one hour ahead). */
const until = (hour) => { const now = new Date(), t = new Date(now); t.setUTCHours(hour, 0, 0, 0); wait(t - now + (t > now ? 0 : 24 * HOUR)); };
/** Lets time pass, with the job that runs every 30 seconds called in larger steps. */
const pass = async (time, step = 10 * MINUTE) => { for (let t = 0; t < time; t += step) { wait(step); await flushMail(); } };

before(async () => {
  web = await serve();
  mock.timers.enable({ apis: ["Date"], now: new Date(new Date().toISOString().slice(0, 10) + "T12:00:00Z") });
  saveSetting("email", "house@example.test");
});
after(() => { mock.timers.reset(); web.close(); smtp.close(); });
beforeEach(async () => { mood = "ok"; wait(20 * MINUTE); await flushMail(); run("DELETE FROM outbox"); inbox.length = 0; });

test("a mail server that breaks down for a day delays messages, and each arrives once", async () => {
  mood = "down";
  const people = [write(), write(), write()];
  await pass(5 * MINUTE, MINUTE / 2);
  assert.deepEqual([inbox.length, mailStatus().waiting, mailStatus().problem], [0, 3, "unreachable"]);
  await pass(24 * HOUR);
  assert.equal(mailStatus().late, true);
  assert.equal(Math.max(...all("SELECT tries FROM outbox").map((m) => m.tries)), 0); // the messages did nothing wrong
  mood = "ok";
  await pass(20 * MINUTE);
  assert.deepEqual(inbox.map((m) => m.to), people);
  await pass(HOUR);
  assert.equal(inbox.length, 3);
  assert.deepEqual([mailStatus().waiting, mailStatus().problem, mailStatus().late, mailStatus().failed.length], [0, null, false, 0]);
});

test("a wrong password is named, and the message leaves once it is corrected", async () => {
  mood = "password";
  const to = write();
  await flushMail();
  assert.equal(mailStatus().problem, "password");
  mood = "ok";
  await pass(20 * MINUTE);
  assert.equal(got(to).length, 1);
});

test("a message refused for now is tried again, others are not held up", async () => {
  mood = "busy";
  const slow = write();
  await flushMail();
  assert.equal(get("SELECT tries FROM outbox").tries, 1);
  mood = "ok";
  const next = write();
  await flushMail();
  assert.deepEqual([got(slow).length, got(next).length], [0, 1]);
  await pass(3 * MINUTE, MINUTE);
  assert.equal(got(slow).length, 1);
  mood = "full"; // the provider's daily limit answers 550, but it passes
  const limited = write();
  await pass(12 * HOUR);
  assert.equal(get("SELECT gave_up FROM outbox WHERE recipient=?", limited).gave_up, null);
  mood = "ok";
  await pass(24 * HOUR);
  assert.equal(got(limited).length, 1);
});

test("when the line drops after sending, the copy carries the same Message-ID", async () => {
  mood = "lost";
  const to = write();
  await flushMail();
  mood = "ok";
  await pass(HOUR);
  const ids = got(to).map((m) => m.id);
  assert.equal(ids.length, 2); // nobody can know whether the first one counted...
  assert.equal(new Set(ids).size, 1); // ...so the guest's mail service sees one and the same message
});

test("an unknown address, or two days without success, is reported to the team", async () => {
  write("nobody@example.test");
  const b = createManual({ ...guest, name: "Ana", phone: "+212600112233", guests: 1, roomId: room.id, arrival: day(20), departure: day(22) }, me);
  await flushMail();
  assert.deepEqual(mailStatus().failed.map((m) => m.subject), ["Hello"]); // at once: trying again would change nothing
  run("DELETE FROM outbox");
  inbox.length = 0;
  mood = "busy";
  cancelBooking(byId(b.id), { by: "house", reason: "Storm" }, me);
  await pass(47 * HOUR);
  assert.equal(mailStatus().failed.length, 0);
  await pass(2 * HOUR);
  let staff = await signIn();
  const o = await (await web.get("/api/admin/overview", staff)).json();
  assert.deepEqual([o.mail.failed.length, o.mail.failed[0].name, o.mail.failed[0].phone, o.mail.failed[0].booking_id], [1, "Ana", "+212600112233", b.id]);
  const { id } = o.mail.failed[0];
  const press = async (what) => (await web.post(`/api/admin/outbox/${id}/${what}`, {}, staff)).status;
  mood = "ok";
  assert.equal(await press("again"), 200);
  await pass(5 * MINUTE, MINUTE);
  assert.deepEqual([got(b.email).length, mailStatus().failed.length, await press("again"), await press("aside")], [1, 0, 404, 404]); // sent: nothing to repeat
  mood = "busy";
  write();
  await pass(50 * HOUR);
  staff = await signIn();
  const [left] = mailStatus().failed;
  assert.equal((await web.post(`/api/admin/outbox/${left.id}/aside`, {}, staff)).status, 200);
  assert.equal(mailStatus().failed.length, 0);
});

test("each step of a booking writes to the right people, in the guest's language", async () => {
  const ask = (x = {}) => createBooking({ ...guest, guests: 1, profile: "international", roomId: room.id, arrival: day(30), departure: day(34), ...x });
  const subjects = async () => { await flushMail(); const s = all("SELECT recipient, kind, subject FROM outbox ORDER BY id"); run("DELETE FROM outbox"); return s.map((m) => [m.recipient, m.kind]); };
  const b = ask({ lang: "ar" });
  assert.match(get("SELECT html FROM outbox WHERE kind='requested'").html, /lang="ar" dir="rtl"/);
  assert.deepEqual(await subjects(), [[b.email, "requested"], ["house@example.test", "house_request"]]);
  confirmBooking(b, me);
  assert.deepEqual(await subjects(), [[b.email, "confirmed"]]);
  const change = { departure: day(35) };
  changeStay(byId(b.id), { ...change, expected: planChange(byId(b.id), change).row.total }, me);
  assert.deepEqual(await subjects(), [[b.email, "changed"]]);
  cancelBooking(byId(b.id), { by: "guest" });
  assert.deepEqual(await subjects(), [[b.email, "cancelled"], ["house@example.test", "house_cancelled"]]);
  rejectBooking(ask(), { reason: "Full" }, me);
  assert.deepEqual((await subjects()).at(-1)[1], "rejected");
  createManual({ ...guest, email: "", guests: 1, roomId: room.id, arrival: day(30), departure: day(31) }, me);
  assert.deepEqual(await subjects(), []);
});

test("the text version keeps the link, and the house's contacts are under each message", async () => {
  saveSetting("phone", "+212 528 00 00 00");
  const b = createManual({ ...guest, name: "Tom & <Ann>", lang: "en", guests: 1, roomId: room.id, arrival: day(40), departure: day(41) }, me);
  await flushMail();
  const [{ text }] = got(b.email);
  const body = text.replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const [plain, html] = body.split(/Content-Type: text\/html/);
  assert.match(plain, new RegExp(`Open my booking: https://example.test/en/booking\\?ref=${b.ref}&key=`));
  assert.match(plain, /Tom & <Ann>/);
  assert.match(html, /Tom &amp; &lt;Ann&gt;/);
  assert.match(html, /\+212 528 00 00 00/);
});

test("guests are sent to the online identity form only when the house has opened it", () => {
  const said = () => { createManual({ ...guest, lang: "en", guests: 1, roomId: room.id, arrival: day(42), departure: day(43) }, me); return all("SELECT html FROM outbox ORDER BY id DESC LIMIT 1")[0].html; };
  assert.match(said(), /Bring an identity document/);
  saveSetting("onlineCheckin", true);
  assert.match(said(), /Fill in the check-in form/);
  saveSetting("onlineCheckin", false);
});

test("the reminder: once per arrival date, in the day, and not right after another message", async () => {
  until(12);
  const reminders = () => all("SELECT o.recipient FROM outbox o WHERE kind='reminder'").length;
  const b = createManual({ ...guest, guests: 1, roomId: room.id, arrival: day(6), departure: day(9) }, me);
  createManual({ ...guest, email: "", guests: 1, roomId: room.id, arrival: day(6), departure: day(9) }, me);
  sendReminders();
  assert.equal(reminders(), 0); // six days before
  wait(72 * HOUR);
  until(1); // the middle of the night
  sendReminders();
  assert.equal(reminders(), 0);
  until(12);
  sendReminders();
  sendReminders();
  assert.equal(reminders(), 1);
  const later = { arrival: day(3), departure: day(5) }; // three days from here, one day later than before
  changeStay(byId(b.id), { ...later, expected: planChange(byId(b.id), later).row.total }, me);
  sendReminders();
  assert.equal(reminders(), 1); // the change has just been announced
  wait(48 * HOUR);
  sendReminders();
  assert.equal(reminders(), 2);
  cancelBooking(byId(b.id), { by: "house", reason: "Test" }, me);
  saveSetting("reminderDays", 0);
  createManual({ ...guest, guests: 1, roomId: room.id, arrival: day(8), departure: day(9) }, me);
  sendReminders();
  assert.equal(reminders(), 2);
});

test("copies of e-mails are kept for three months", async () => {
  write();
  await flushMail();
  wait(80 * 24 * HOUR);
  purgeMail();
  assert.equal(all("SELECT id FROM outbox").length, 1);
  wait(11 * 24 * HOUR);
  purgeMail();
  assert.equal(all("SELECT id FROM outbox").length, 0);
});

test("a calendar that cannot be read keeps its dates closed and warns the team", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const id = insert("feeds", { room_id: room.id, channel: "Airbnb", url: "https://127.0.0.1/private.ics", units: 1, token: "late", last_sync: new Date().toISOString() });
  insert("blocks", { room_id: room.id, start: today, end: day(400), units: 1, reason: "Airbnb", feed_id: id, uid: "x" });
  const quiet = insert("feeds", { room_id: room.id, channel: "Booking.com", url: "", units: 1, token: "ours" }); // only our own link
  assert.deepEqual(lateFeeds(), []);
  await syncFeeds();
  const feed = () => get("SELECT * FROM feeds WHERE id=?", id);
  assert.ok(feed().last_error && feed().last_try);
  assert.deepEqual(lateFeeds(), []); // one failure is not worth an alarm
  wait(2 * HOUR);
  const { calendars } = await (await web.get("/api/admin/overview", await signIn())).json();
  assert.deepEqual(calendars.map((f) => [f.channel, f.room.fr, Boolean(f.last_error)]), [["Airbnb", room.name.fr, true]]);
  assert.equal(all("SELECT id FROM blocks WHERE feed_id=?", id).length, 1);
  update("feeds", id, { last_sync: null });
  assert.equal(lateFeeds(room.id).length, 1);
  run("DELETE FROM blocks WHERE feed_id=?", id);
  run("DELETE FROM feeds WHERE id IN (?,?)", id, quiet);
});

test("the free wave forecast stops when the site opens to real guests", async () => {
  assert.equal(wavesAllowed(), true);
  saveSetting("mode", "live");
  assert.equal(wavesAllowed(), false);
  const answer = await web.get("/api/waves");
  assert.deepEqual([answer.status, (await answer.json()).error, (await (await web.get("/api/site")).json()).waves], [404, "waves_off", false]);
  env.waveKey = "paid";
  assert.equal(wavesAllowed(), true);
  env.waveKey = "";
  saveSetting("mode", "test");
  assert.throws(() => queueMail({ to: "a@b.co", subject: null }), TypeError);
  assert.throws(() => rejectBooking({ id: 0 }, { reason: "None" }, me), code("not_found"));
});
