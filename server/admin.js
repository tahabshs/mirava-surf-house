// Back office: JSON only. Every route names the permission it needs (see roles.js), and is refused without it.
import { randomBytes } from "node:crypto";
import { readdirSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import express from "express";
import { all, db, DEFAULT_SETTINGS, get, insert, now, run, saveSetting, settings, transaction, update } from "./db.js";
import { env } from "./env.js";
import { addPerson, changePassword, changePerson, closeSession, hasPeople, people, resetPassword, SESSION_HOURS, signIn, userOf } from "./accounts.js";
import { byId, createManual, fail, freeUnits, quote, takenByNight } from "./bookings.js";
import { isHttps } from "./headers.js";
import { activity, eventsOf, logActivity, logEvent } from "./history.js";
import { actionsFor, cancelBooking, changeContact, changeStay, checkIn, checkOut, confirmBooking, doubtsAbout, markNoShow, planChange, rejectBooking, undoStep } from "./lifecycle.js";
import { copyDatabase } from "./migrations.js";
import { correctLine, paymentMethods, paymentsOf, recordPayment, recordRefund } from "./payments.js";
import { newToken, syncFeeds } from "./ical.js";
import { flushMail, mailStatus } from "./mail.js";
import { checkLink } from "./outside.js";
import { can, ROLES } from "./roles.js";
import { visitorOf } from "./limits.js";
import { unseal } from "./vault.js";
import { addDays, CATEGORIES, eachNight, isDate, MOMENTS, todayInMorocco } from "../shared/stay.js";

/* ---------- session ---------- */
const COOKIE = "mirava_session";
const COOKIE_PATH = "/api/admin";
const tokenOf = (req) => (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) || "";

/* ---------- checks for editable tables ---------- */
const bad = (field) => fail("invalid", 400, { field });
const whole = (min, max) => (v, k) => (Number.isInteger(Number(v)) && v !== "" && v !== null && Number(v) >= min && Number(v) <= max ? Number(v) : bad(k));
const maybe = (check) => (v, k) => (v === "" || v === null || v === undefined ? null : check(v, k));
const oneOf = (...list) => (v, k) => (list.includes(v) ? v : bad(k));
const str = (max, required = false) => (v, k) => { const s = String(v ?? "").trim().slice(0, max); return required && !s ? bad(k) : s; };
const day = (v, k) => (isDate(v) ? v : bad(k));
const flag = (v) => (v ? 1 : 0);
const i18n = (v, k) => {
  const o = Object.fromEntries(["en", "fr", "ar"].map((l) => [l, String(v?.[l] ?? "").trim().slice(0, 2000)]));
  const any = o.fr || o.en || o.ar;
  if (!any && k !== "text") bad(k);
  for (const l of ["en", "fr", "ar"]) o[l] ||= any || "";
  return o;
};
const roomId = (v, k) => (get("SELECT id FROM rooms WHERE id=?", Number(v) || 0) ? Number(v) : bad(k));
const photos = (v) => (Array.isArray(v) ? v.filter((p) => /^\/(uploads|assets)\/[\w.-]+$/.test(p)).slice(0, 12) : []);
const inOrder = (r) => { if (r.start && r.end && r.end < r.start) bad("end"); };

/** Stays from today on that take places in a room. */
const upcoming = (roomId) => all("SELECT b.id, b.ref, b.name, b.arrival, b.departure FROM occupied o JOIN bookings b ON b.id=o.id WHERE o.source='booking' AND o.room_id=? AND o.end>? AND o.test=? ORDER BY b.arrival", roomId, todayInMorocco(), settings().mode === "live" ? 0 : 1);
/** Closing something that is already booked is allowed, but never without saying so first. */
const warnAbout = (bookings, force) => { if (bookings.length && !force) fail("has_bookings", 409, { bookings: bookings.slice(0, 20), count: bookings.length }); };
/** Nights from today on where more is taken than the room has. */
const oversoldNights = (room, extra = 0, from = todayInMorocco(), to = addDays(todayInMorocco(), 400), options = {}) => {
  const taken = takenByNight(room.id, from, to, { echoes: false, ...options });
  return eachNight(from, to).filter((d) => (taken[d] || 0) + extra > room.units);
};

const link = (v, k) => { const url = String(v ?? "").trim(); try { if (url) checkLink(url); } catch { bad(k); } return url; };

/** `read` and `write` are permissions. */
const TABLES = {
  rooms: { read: "desk", write: "house", fields: { kind: oneOf("shared", "private"), units: whole(1, 200), capacity: whole(1, 12), price: whole(1, 100000), bath: oneOf("shared", "private"), name: i18n, text: i18n, photos, active: flag, sort: whole(0, 999) }, saved: { example: 0 }, order: "sort, id",
    check: (r, id, force) => {
      if (!id) return;
      const booked = upcoming(id);
      if (!r.active) warnAbout(booked, force);
      const over = new Set(oversoldNights({ id, units: r.units }));
      if (over.size) warnAbout(booked.filter((b) => eachNight(b.arrival, b.departure).some((d) => over.has(d))), force);
    } },
  activities: { read: "desk", write: "house", fields: { category: oneOf(...CATEGORIES), price: whole(0, 100000), unit: oneOf("person", "item"), moment: oneOf(...MOMENTS), name: i18n, text: i18n, active: flag, sort: whole(0, 999) }, saved: { example: 0 }, order: "sort, id" },
  seasons: { read: "house", write: "house", fields: { name: str(80, true), start: day, end: day, percent: whole(-90, 500), prices: (v) => Object.fromEntries(Object.entries(v || {}).filter(([k, p]) => /^\d+$/.test(k) && Number(p) > 0).map(([k, p]) => [k, Math.round(Number(p))])) }, order: "start",
    check: (r, id) => { inOrder(r); if (get("SELECT id FROM seasons WHERE id<>? AND start<=? AND end>=?", id || 0, r.end, r.start)) fail("season_overlap"); } },
  promos: { read: "house", write: "house", fields: { code: (v, k) => (/^[A-Z0-9-]{3,20}$/.test(String(v).trim().toUpperCase()) ? String(v).trim().toUpperCase() : bad(k)), percent: whole(1, 100), start: maybe(day), end: maybe(day), max_uses: maybe(whole(1, 100000)), min_nights: maybe(whole(1, 60)), active: flag }, order: "id DESC",
    check: (r, id) => { inOrder(r); if (get("SELECT id FROM promos WHERE code=? AND id<>?", r.code, id || 0)) bad("code"); } },
  events: { read: "house", write: "house", fields: { date: day, time: str(20), title: i18n, text: i18n }, order: "date DESC" },
  feeds: { read: "settings", write: "settings", fields: { room_id: roomId, channel: str(40, true), url: link, units: whole(1, 200) }, created: () => ({ token: newToken() }), order: "id" },
  blocks: { read: "desk", write: "desk", fields: { room_id: roomId, start: day, end: day, units: whole(1, 200), reason: str(120) }, order: "start DESC", where: "feed_id IS NULL",
    check: (r, id, force) => {
      if (r.end <= r.start) bad("end");
      const room = get("SELECT * FROM rooms WHERE id=?", r.room_id);
      const over = new Set(oversoldNights(room, r.units, r.start, r.end, { exceptBlock: id || 0 }));
      if (over.size) warnAbout(upcoming(r.room_id).filter((b) => eachNight(b.arrival, b.departure).some((d) => over.has(d))), force);
    } },
};

/* ---------- settings ---------- */
const num = (min, max) => (v, k) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : bad(k));
const SETTINGS = {
  minNights: whole(1, 60), minNightsMoroccan: whole(1, 60), depositPercent: whole(0, 100), euroRate: num(1, 100), requestHours: whole(1, 336), idRetentionDays: whole(1, 3650),
  policy: (v, k) => (Array.isArray(v) && v.length && v.length <= 6 ? v.map((p) => ({ days: whole(0, 365)(p.days, k), refund: whole(0, 100)(p.refund, k) })) : bad(k)),
  email: (v, k) => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? String(v).trim() : bad(k)),
  whatsapp: (v) => String(v || "").replace(/\D/g, "").slice(0, 16),
  instagram: (v, k) => (!v || /^https:\/\/(www\.)?instagram\.com\/\S+$/.test(v) ? v : bad(k)),
  paymentMethods: (v, k) => (Array.isArray(v) && v.length <= 10 ? [...new Set(v.map((x) => str(40)(x)).filter((x) => x && !["cash", "transfer"].includes(x)))] : bad(k)),
  paymentInfo: (v) => i18n(v, "text"), // may stay empty
  phone: str(40), checkIn: str(60), checkOut: str(60), restaurantHours: str(120), buffetHours: str(120),
  company: (v) => Object.fromEntries(Object.keys(DEFAULT_SETTINGS.company).map((k) => [k, String(v?.[k] ?? "").trim().slice(0, 300)])),
  texts: (v) => Object.fromEntries(["en", "fr", "ar"].map((l) => [l, Object.fromEntries(Object.entries(v?.[l] || {}).filter(([k, t]) => /^[\w.]{1,80}$/.test(k) && typeof t === "string").map(([k, t]) => [k, t.slice(0, 3000)]))])),
  photos: (v) => Object.fromEntries(Object.entries(v || {}).filter(([k, p]) => /^[\w-]{1,40}$/.test(k) && /^\/uploads\/[\w.-]+$/.test(p))),
};
/** What still stands between the example site and real bookings. */
function checklist() {
  const s = settings();
  const waiting = (t) => get(`SELECT COUNT(*) n FROM ${t} WHERE example=1 AND active=1`).n;
  return [
    { id: "rooms", ok: !waiting("rooms") && Boolean(get("SELECT id FROM rooms WHERE active=1")), required: true },
    { id: "activities", ok: !waiting("activities"), required: true },
    { id: "email", ok: Boolean(s.email), required: true },
    { id: "company", ok: Boolean(s.company.name && s.company.address && s.company.ice), required: true },
    { id: "smtp", ok: mailStatus().configured, required: true },
    { id: "siteUrl", ok: Boolean(env.siteUrl), required: true },
    { id: "whatsapp", ok: Boolean(s.whatsapp) },
    { id: "photos", ok: Object.keys(s.photos || {}).length > 0 },
    { id: "waves", ok: Boolean(env.waveKey) },
  ];
}

/* ---------- files ---------- */
const TYPES = [["jpg", (b) => b[0] === 0xff && b[1] === 0xd8], ["png", (b) => b.readUInt32BE(0) === 0x89504e47], ["webp", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"]];
export function backup(name = todayInMorocco()) {
  const dir = path.join(env.dataDir, "backups");
  const file = copyDatabase(db, path.join(dir, `mirava-${name}.db`)); // today's copy is replaced by a fresher one
  const mine = readdirSync(dir).filter((f) => /^mirava-\d{4}-\d\d-\d\d\.db$/.test(f)).sort();
  mine.slice(0, -14).forEach((f) => unlinkSync(path.join(dir, f))); // keep two weeks
  return file;
}

/**
 * Deletes uploaded photos that nothing has shown for a month: longer than the backups that might still need them are kept.
 * The date of a file says when it was last in use.
 */
export function purgePhotos() {
  const dir = path.join(env.dataDir, "uploads");
  const used = JSON.stringify([all("SELECT photos FROM rooms"), settings().photos || {}]);
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (!/^[0-9a-f]{20}\.(jpg|png|webp)$/.test(name)) continue;
    if (used.includes(name)) utimesSync(file, new Date(), new Date());
    else if (statSync(file).mtimeMs < Date.now() - 30 * 864e5) unlinkSync(file);
  }
}

/* ---------- accounting export ---------- */
const cell = (v) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) && !/^-?\d+$/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`; };
/** Semicolons and a byte-order mark: opens correctly in a French Excel. */
const csv = (rows) => "\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n");

/* ---------- routes ---------- */
export function adminRouter() {
  const r = express.Router();
  r.declared = []; // [method, path, permission], walked by the tests
  /** The only way to add a route that needs a signed-in person. */
  const on = (method, address, permission, ...work) => {
    r.declared.push([method, address, permission]);
    r[method](address, (req, _res, next) => (can(req.user, permission) ? next() : fail("forbidden", 403)), ...work);
  };
  const testing = () => (settings().mode === "live" ? 0 : 1);

  /* signing in */
  r.get("/session", (req, res) => {
    const user = userOf(tokenOf(req));
    res.set("Cache-Control", "no-store").json(user ? { user: { name: user.name, login: user.login, role: user.role }, can: ROLES[user.role], choosePassword: Boolean(user.temporary_until) } : { user: null, noAccount: !hasPeople() });
  });
  r.post("/login", async (req, res) => {
    const token = await signIn(req.body, visitorOf(req.ip));
    if (tokenOf(req)) closeSession(tokenOf(req));
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: isHttps(req), maxAge: SESSION_HOURS * 36e5, path: COOKIE_PATH }).json({ ok: true });
  });
  r.post("/logout", (req, res) => { closeSession(tokenOf(req)); res.clearCookie(COOKIE, { path: COOKIE_PATH }).json({ ok: true }); });
  r.use((req, res, next) => {
    req.user = userOf(tokenOf(req)) || fail("signed_out", 401);
    res.set("Cache-Control", "no-store");
    next();
  });
  r.post("/password", async (req, res) => { await changePassword(req.user, req.body, tokenOf(req)); res.json({ ok: true }); });
  r.use((req, _res, next) => (req.user.temporary_until ? fail("choose_password", 403) : next()));

  /* people */
  on("get", "/people", "owner", (_req, res) => res.json(people()));
  on("post", "/people", "owner", async (req, res) => { const password = await addPerson(req.body, req.user.name); res.json({ password, people: people() }); });
  on("put", "/people/:id", "owner", (req, res) => { changePerson(req.params.id, req.body, req.user.name); res.json({ people: people() }); });
  on("post", "/people/:id/password", "owner", async (req, res) => { const password = await resetPassword(req.params.id, req.user.name); res.json({ password, people: people() }); });
  on("get", "/activity", "owner", (req, res) => res.json(activity(Number(req.query.before) || 0)));

  /* today and calendar */
  on("get", "/overview", "desk", (req, res) => {
    const today = todayInMorocco();
    const test = testing();
    const brief = "SELECT id, ref, name, guests, units, arrival, departure, status, total, paid, balance, payment_status, room_id, phone FROM stays WHERE test=?";
    const rooms = all("SELECT * FROM rooms WHERE active=1");
    const beds = rooms.reduce((n, x) => n + x.units, 0);
    res.json({
      mode: settings().mode, mail: mailStatus(), checklist: can(req.user, "settings") ? checklist() : [], today,
      arriving: all(`${brief} AND status='CONFIRMED' AND arrival<=? ORDER BY arrival`, test, today), leaving: all(`${brief} AND status='CHECKED_IN' AND departure<=? ORDER BY departure`, test, today),
      inHouse: get("SELECT COALESCE(SUM(guests),0) n FROM bookings WHERE test=? AND status='CHECKED_IN'", test).n,
      requests: all(`${brief} AND status='REQUESTED' ORDER BY created`, test),
      refunds: all("SELECT id, ref, name, refund_due FROM stays WHERE test=? AND refund_due>0", test),
      upcoming: all(`${brief} AND status='CONFIRMED' AND arrival>? ORDER BY arrival LIMIT 8`, test, today),
      oversold: all("SELECT * FROM rooms").flatMap((x) => { const nights = oversoldNights(x); return nights.length ? [{ room: x.name, nights: nights.length, first: nights[0] }] : []; }),
      outside: all("SELECT b.id, b.start, b.end, b.reason, r.name room FROM blocks b JOIN rooms r ON r.id=b.room_id WHERE b.echo=1 AND b.uncovered_since IS NOT NULL AND b.end>?", today),
      occupancy: eachNight(today, addDays(today, 30)).map((d) => ({ date: d, share: beds ? 1 - rooms.reduce((n, x) => n + freeUnits(x, d, addDays(d, 1)), 0) / beds : 0 })),
      unread: get("SELECT COUNT(*) n FROM messages WHERE read=0").n,
      visits: all("SELECT day, SUM(count) count FROM visits WHERE day>=? GROUP BY day ORDER BY day", addDays(today, -29)),
      pages: all("SELECT page, SUM(count) count FROM visits WHERE day>=? GROUP BY page ORDER BY count DESC LIMIT 8", addDays(today, -29)),
      languages: all("SELECT lang, SUM(count) count FROM visits WHERE day>=? GROUP BY lang ORDER BY count DESC", addDays(today, -29)),
    });
  });
  on("get", "/calendar", "desk", (req, res) => {
    const from = isDate(req.query.from) ? req.query.from : todayInMorocco();
    const to = addDays(from, 28);
    res.json({
      from, to,
      rooms: all("SELECT * FROM rooms WHERE active=1 OR id IN (SELECT room_id FROM occupied WHERE start<? AND end>?) ORDER BY sort, id", to, from).map((x) => ({ id: x.id, name: x.name, units: x.units, kind: x.kind, active: x.active, free: eachNight(from, to).map((d) => freeUnits(x, d, addDays(d, 1))) })),
      bookings: all("SELECT b.id, b.ref, b.name, b.room_id, b.units, o.start, o.end, b.status FROM occupied o JOIN bookings b ON b.id=o.id WHERE o.source='booking' AND o.test=? AND o.start<? AND o.end>? ORDER BY o.start", testing(), to, from),
      blocks: all("SELECT * FROM blocks WHERE start<? AND end>? ORDER BY start", to, from),
    });
  });

  /* bookings */
  on("get", "/bookings", "desk", (req, res) => {
    const q = `%${String(req.query.q || "").trim().slice(0, 60)}%`;
    const status = String(req.query.status || "");
    res.json(all("SELECT * FROM stays WHERE test=? AND (?='' OR status=?) AND (ref LIKE ? OR name LIKE ? OR email LIKE ? OR phone LIKE ?) ORDER BY arrival DESC, id DESC LIMIT 300", testing(), status, status, q, q, q, q).map(shown));
  });
  /** The guest's private key and the disguised address stay on the server. */
  const shown = ({ token, asked_from, ...b }) => b;
  const booking = (req) => byId(Number(req.params.id) || 0) || fail("not_found", 404);
  const mayManageMoney = (req) => can(req.user, "money");
  /** Cancelling a paid stay decides how much goes back to the guest. */
  const mayCancel = (req, b) => b.paid <= 0 || mayManageMoney(req);
  /** The desk needs a guest's documents on arrival and during the stay, not before and not after. */
  const mayIdentify = (req, b) => can(req.user, "identity") || b.status === "CHECKED_IN" || (b.status === "CONFIRMED" && b.arrival <= todayInMorocco());
  const full = (req, b) => {
    const form = get("SELECT created FROM checkins WHERE booking_id=?", b.id);
    return {
      ...shown(b), payments: paymentsOf(b.id), methods: paymentMethods(), events: eventsOf(b.id), doubts: doubtsAbout(b),
      can: actionsFor(b).filter((x) => x !== "cancel" || mayCancel(req, b)), checkin: form ? { created: form.created, open: mayIdentify(req, b) } : null,
    };
  };
  const needsMoney = (req, asked) => { if (asked && !mayManageMoney(req)) fail("forbidden", 403); };
  on("get", "/bookings/:id", "desk", (req, res) => res.json(full(req, booking(req))));
  on("get", "/bookings/:id/identity", "desk", (req, res) => {
    const b = booking(req);
    if (!mayIdentify(req, b)) fail("forbidden", 403);
    const form = get("SELECT data FROM checkins WHERE booking_id=?", b.id) || fail("not_found", 404);
    logActivity(req.user.name, "identity_seen", { ref: b.ref });
    res.json({ guests: unseal(form.data, b.id) || fail("unreadable", 409) });
  });
  on("post", "/quote", "desk", (req, res) => res.json(quote(req.body, { staff: true })));
  on("post", "/bookings", "desk", (req, res) => res.json(full(req, createManual(req.body, req.user.name))));
  on("post", "/bookings/:id/preview", "desk", (req, res) => {
    needsMoney(req, req.body.price === "keep");
    const { row, ...plan } = planChange(booking(req), req.body);
    res.json({ ...plan, total: row.total, units: row.units, lines: row.lines });
  });
  const act = (name, permission, work) => on("post", `/bookings/:id/${name}`, permission, (req, res) => {
    const b = booking(req);
    work(b, req.body, req.user.name, req);
    flushMail();
    res.json(full(req, byId(b.id)));
  });
  act("confirm", "desk", (b, body, author) => confirmBooking(b, author, { checked: body.checked === true }));
  act("reject", "desk", (b, body, author) => rejectBooking(b, body, author));
  act("cancel", "desk", (b, body, author, req) => { if (!mayCancel(req, b)) fail("forbidden", 403); cancelBooking(b, { by: "house", refund: body.refund, reason: body.reason }, author); });
  act("checkin", "desk", (b, _body, author) => checkIn(b, author));
  act("checkout", "desk", (b, _body, author) => checkOut(b, author));
  act("noshow", "desk", (b, _body, author) => markNoShow(b, author));
  act("undo", "desk", (b, _body, author) => undoStep(b, author));
  act("change", "desk", (b, body, author, req) => { needsMoney(req, body.price === "keep"); changeStay(b, body, author); });
  act("contact", "desk", (b, body, author) => changeContact(b, body, author));
  act("note", "desk", (b, body, author) => { update("bookings", b.id, { staff_note: String(body.note || "").slice(0, 3000) }); logEvent(b.id, "note", author); });
  act("payment", "desk", (b, body, author, req) => { needsMoney(req, body.adjustment); recordPayment(b, body, author); });
  act("refund", "money", (b, body, author) => recordRefund(b, body, author));
  act("correct", "money", (b, body, author) => correctLine(b, body, author));

  /* messages */
  on("get", "/messages", "desk", (_req, res) => res.json(all("SELECT * FROM messages ORDER BY id DESC LIMIT 200")));
  on("post", "/messages/:id/read", "desk", (req, res) => { run("UPDATE messages SET read=1 WHERE id=?", Number(req.params.id) || 0); res.json({ ok: true }); });
  on("get", "/outbox", "settings", (_req, res) => res.json(all("SELECT id, created, recipient, subject, html, sent, tries, error FROM outbox ORDER BY id DESC LIMIT 100"))); // holds guests' private links

  /* settings, texts, photos */
  on("get", "/settings", "settings", (_req, res) => { const { seeded, ...s } = settings(); res.json(s); });
  on("put", "/settings", "settings", (req, res) => {
    const before = settings();
    const entries = Object.entries(req.body).filter(([k]) => Object.hasOwn(SETTINGS, k)).map(([k, v]) => [k, SETTINGS[k](v, k)]);
    const changed = entries.filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k]));
    transaction(() => {
      changed.forEach(([k, v]) => saveSetting(k, v));
      if (changed.length) logActivity(req.user.name, "settings_changed", { fields: changed.map(([k]) => k) });
    });
    res.json({ ok: true });
  });
  on("put", "/mode", "owner", (req, res) => {
    const mode = req.body.mode === "live" ? "live" : "test";
    if (mode === "live" && checklist().some((c) => c.required && !c.ok)) fail("not_ready", 409);
    transaction(() => { saveSetting("mode", mode); logActivity(req.user.name, "mode_changed", { mode }); });
    res.json({ ok: true });
  });
  on("post", "/photos", "house", express.raw({ type: "image/*", limit: "12mb" }), (req, res) => {
    const type = Buffer.isBuffer(req.body) && req.body.length > 12 && TYPES.find(([, is]) => is(req.body));
    if (!type) fail("image");
    const name = `${randomBytes(10).toString("hex")}.${type[0]}`;
    writeFileSync(path.join(env.dataDir, "uploads", name), req.body);
    logActivity(req.user.name, "photo_added");
    res.json({ url: `/uploads/${name}` });
  });

  /* calendars */
  on("post", "/sync", "settings", async (_req, res) => { await syncFeeds(); res.json(all("SELECT * FROM feeds ORDER BY id")); });
  on("get", "/overlaps", "settings", (_req, res) => res.json(all("SELECT * FROM blocks WHERE echo=1 ORDER BY start")));

  /* exports */
  const range = (req) => [isDate(req.query.from) ? req.query.from : "2000-01-01", isDate(req.query.to) ? req.query.to : "2999-12-31"];
  const file = (req, res, name, body) => { logActivity(req.user.name, "exported", { file: name }); res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` }).send(body); };
  on("get", "/export/payments.csv", "reports", (req, res) => {
    const kinds = { deposit: "Acompte", payment: "Paiement", refund: "Remboursement" };
    const ways = { cash: "Espèces", transfer: "Virement", card: "Carte", other: "Autre" };
    const rows = all("SELECT p.*, b.ref, b.name, b.arrival, b.departure FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE b.test=? AND p.paid_on BETWEEN ? AND ? ORDER BY p.paid_on, p.id", testing(), ...range(req));
    file(req, res, "mirava-paiements.csv", csv([["Date", "Réservation", "Client", "Type", "Mode", "Montant MAD TTC", "Référence du paiement", "Note", "Dérogation", "Noté par", "Noté le", "Arrivée", "Départ"],
      ...rows.map((x) => [x.paid_on, x.ref, x.name, kinds[x.kind] + (x.corrects ? " (correction)" : ""), ways[x.method] || x.method, x.amount, x.reference, x.note, x.adjustment, x.author, x.created.slice(0, 16).replace("T", " "), x.arrival, x.departure])]));
  });
  on("get", "/export/bookings.csv", "reports", (req, res) => {
    const rows = all("SELECT b.*, r.name room FROM stays b JOIN rooms r ON r.id=b.room_id WHERE b.test=? AND b.arrival BETWEEN ? AND ? ORDER BY b.arrival", testing(), ...range(req));
    file(req, res, "mirava-reservations.csv", csv([["Référence", "Statut", "Client", "E-mail", "Téléphone", "Profil", "Arrivée", "Départ", "Personnes", "Chambre", "Unités", "Hébergement MAD", "Activités MAD", "Remise MAD", "Total MAD TTC", "Payé MAD"],
      ...rows.map((b) => { const sum = (t) => b.lines.filter((l) => l.type === t).reduce((n, l) => n + l.amount, 0); return [b.ref, b.status, b.name, b.email, b.phone, b.profile, b.arrival, b.departure, b.guests, JSON.parse(typeof b.room === "string" ? b.room : JSON.stringify(b.room)).fr, b.units, sum("stay"), sum("extra"), sum("promo"), b.total, b.paid]; })]));
  });
  on("get", "/export/backup.db", "owner", (req, res) => { logActivity(req.user.name, "backup_downloaded"); res.download(backup()); });

  /* editable tables */
  for (const [name, t] of Object.entries(TABLES)) {
    const rows = () => all(`SELECT * FROM ${name} ${t.where ? "WHERE " + t.where : ""} ORDER BY ${t.order}`);
    const row = (id) => get(`SELECT * FROM ${name} WHERE id=? ${t.where ? "AND " + t.where : ""}`, id) || fail("not_found", 404);
    const clean = (body, id) => {
      const next = Object.fromEntries(Object.entries(t.fields).map(([k, check]) => [k, check(body[k], k)]));
      t.check?.(next, id, body.force === true);
      return { ...next, ...t.saved };
    };
    const titleOf = (x) => { const v = x.name ?? x.title ?? x.code ?? x.channel ?? x.reason ?? ""; return typeof v === "object" ? v.fr || v.en || "" : v; };
    const save = (req, action, x, work) => transaction(() => { work(); logActivity(req.user.name, action, { table: name, title: titleOf(x), ...(x.start && { start: x.start, end: x.end }) }); });
    on("get", `/${name}`, t.read, (_req, res) => res.json(rows()));
    on("post", `/${name}`, t.write, (req, res) => { const next = clean(req.body); save(req, "added", next, () => insert(name, { ...next, ...t.created?.() })); res.json(rows()); });
    on("put", `/${name}/:id`, t.write, (req, res) => { const { id } = row(Number(req.params.id) || 0); const next = clean(req.body, id); save(req, "changed", next, () => update(name, id, next)); res.json(rows()); });
    on("delete", `/${name}/:id`, t.write, (req, res) => {
      const old = row(Number(req.params.id) || 0);
      // Rooms with history stay: old bookings still point to them.
      if (name === "rooms" && ["bookings", "blocks", "feeds"].some((x) => get(`SELECT id FROM ${x} WHERE room_id=? LIMIT 1`, old.id))) fail("in_use", 409);
      save(req, "deleted", old, () => run(`DELETE FROM ${name} WHERE id=?`, old.id));
      res.json(rows());
    });
  }
  return r;
}
