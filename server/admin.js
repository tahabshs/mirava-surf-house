// Back office: one password, signed session cookie, JSON only.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import express from "express";
import { all, db, DEFAULT_SETTINGS, get, insert, now, run, saveSetting, settings, transaction, update } from "./db.js";
import { env } from "./env.js";
import { byId, createManual, fail, freeUnits, quote, takenByNight } from "./bookings.js";
import { eventsOf, logEvent } from "./history.js";
import { actionsFor, cancelBooking, changeContact, changeStay, checkIn, checkOut, confirmBooking, doubtsAbout, markNoShow, planChange, rejectBooking, undoStep } from "./lifecycle.js";
import { copyDatabase } from "./migrations.js";
import { correctLine, paymentMethods, paymentsOf, recordPayment, recordRefund } from "./payments.js";
import { newToken, syncFeeds } from "./ical.js";
import { flushMail, mailStatus } from "./mail.js";
import { addDays, CATEGORIES, eachNight, isDate, MOMENTS, todayInMorocco } from "../shared/stay.js";

/* ---------- session ---------- */
const COOKIE = "mirava_admin";
const HOURS = 12;
const sha = (v) => createHash("sha256").update(String(v)).digest();
if (!settings().secret) saveSetting("secret", randomBytes(32).toString("hex"));
// Changing the password signs everybody out.
const sign = (v) => createHmac("sha256", settings().secret + env.adminPassword).update(v).digest("base64url");
const signedIn = (req) => {
  const [until, mac] = (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1).split(".") || [];
  return Boolean(mac) && Number(until) > Date.now() && timingSafeEqual(sha(mac), sha(sign(until)));
};
const attempts = new Map();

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

const TABLES = {
  rooms: { fields: { kind: oneOf("shared", "private"), units: whole(1, 200), capacity: whole(1, 12), price: whole(1, 100000), bath: oneOf("shared", "private"), name: i18n, text: i18n, photos, active: flag, sort: whole(0, 999) }, saved: { example: 0 }, order: "sort, id",
    check: (r, id, force) => {
      if (!id) return;
      const booked = upcoming(id);
      if (!r.active) warnAbout(booked, force);
      const over = new Set(oversoldNights({ id, units: r.units }));
      if (over.size) warnAbout(booked.filter((b) => eachNight(b.arrival, b.departure).some((d) => over.has(d))), force);
    } },
  activities: { fields: { category: oneOf(...CATEGORIES), price: whole(0, 100000), unit: oneOf("person", "item"), moment: oneOf(...MOMENTS), name: i18n, text: i18n, active: flag, sort: whole(0, 999) }, saved: { example: 0 }, order: "sort, id" },
  seasons: { fields: { name: str(80, true), start: day, end: day, percent: whole(-90, 500), prices: (v) => Object.fromEntries(Object.entries(v || {}).filter(([k, p]) => /^\d+$/.test(k) && Number(p) > 0).map(([k, p]) => [k, Math.round(Number(p))])) }, order: "start",
    check: (r, id) => { inOrder(r); if (get("SELECT id FROM seasons WHERE id<>? AND start<=? AND end>=?", id || 0, r.end, r.start)) fail("season_overlap"); } },
  promos: { fields: { code: (v, k) => (/^[A-Z0-9-]{3,20}$/.test(String(v).trim().toUpperCase()) ? String(v).trim().toUpperCase() : bad(k)), percent: whole(1, 100), start: maybe(day), end: maybe(day), max_uses: maybe(whole(1, 100000)), min_nights: maybe(whole(1, 60)), active: flag }, order: "id DESC",
    check: (r, id) => { inOrder(r); if (get("SELECT id FROM promos WHERE code=? AND id<>?", r.code, id || 0)) bad("code"); } },
  events: { fields: { date: day, time: str(20), title: i18n, text: i18n }, order: "date DESC" },
  feeds: { fields: { room_id: roomId, channel: str(40, true), url: (v, k) => { const s = String(v ?? "").trim(); return !s || /^https:\/\/\S+$/.test(s) ? s : bad(k); }, units: whole(1, 200) }, created: () => ({ token: newToken() }), order: "id" },
  blocks: { fields: { room_id: roomId, start: day, end: day, units: whole(1, 200), reason: str(120) }, order: "start DESC", where: "feed_id IS NULL",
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

/* ---------- accounting export ---------- */
const cell = (v) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) && !/^-?\d+$/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`; };
/** Semicolons and a byte-order mark: opens correctly in a French Excel. */
const csv = (rows) => "\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n");

/* ---------- routes ---------- */
export function adminRouter() {
  const r = express.Router();
  r.post("/login", (req, res) => {
    const recent = (attempts.get(req.ip) || []).filter((t) => t > Date.now() - 15 * 6e4);
    if (recent.length >= 8) fail("too_many", 429);
    if (!timingSafeEqual(sha(req.body?.password), sha(env.adminPassword))) {
      attempts.set(req.ip, [...recent, Date.now()]);
      fail("password", 401);
    }
    attempts.delete(req.ip);
    const until = String(Date.now() + HOURS * 36e5);
    res.cookie(COOKIE, `${until}.${sign(until)}`, { httpOnly: true, sameSite: "strict", secure: req.secure, maxAge: HOURS * 36e5, path: "/api/admin" });
    res.json({ ok: true });
  });
  r.post("/logout", (_req, res) => res.clearCookie(COOKIE, { path: "/api/admin" }).json({ ok: true }));
  r.use((req, res, next) => {
    if (!signedIn(req)) fail("signed_out", 401);
    res.set("Cache-Control", "no-store");
    next();
  });

  const authorOf = () => "Back office"; // one shared sign-in for now

  r.get("/overview", (_req, res) => {
    const today = todayInMorocco();
    const s = settings();
    const test = s.mode === "live" ? 0 : 1;
    const brief = "SELECT id, ref, name, guests, units, arrival, departure, status, total, paid, balance, payment_status, room_id, phone FROM stays WHERE test=?";
    const rooms = all("SELECT * FROM rooms WHERE active=1");
    const beds = rooms.reduce((n, x) => n + x.units, 0);
    res.json({
      mode: s.mode, mail: mailStatus(), checklist: checklist(), today,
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

  r.get("/calendar", (req, res) => {
    const from = isDate(req.query.from) ? req.query.from : todayInMorocco();
    const to = addDays(from, 28);
    const test = settings().mode === "live" ? 0 : 1;
    res.json({
      from, to,
      rooms: all("SELECT * FROM rooms WHERE active=1 OR id IN (SELECT room_id FROM occupied WHERE start<? AND end>?) ORDER BY sort, id", to, from).map((x) => ({ id: x.id, name: x.name, units: x.units, kind: x.kind, active: x.active, free: eachNight(from, to).map((d) => freeUnits(x, d, addDays(d, 1))) })),
      bookings: all("SELECT b.id, b.ref, b.name, b.room_id, b.units, o.start, o.end, b.status FROM occupied o JOIN bookings b ON b.id=o.id WHERE o.source='booking' AND o.test=? AND o.start<? AND o.end>? ORDER BY o.start", test, to, from),
      blocks: all("SELECT * FROM blocks WHERE start<? AND end>? ORDER BY start", to, from),
    });
  });

  /* bookings */
  r.get("/bookings", (req, res) => {
    const q = `%${String(req.query.q || "").slice(0, 80)}%`;
    const status = String(req.query.status || "");
    res.json(all("SELECT * FROM stays WHERE test=? AND (?='' OR status=?) AND (ref LIKE ? OR name LIKE ? OR email LIKE ? OR phone LIKE ?) ORDER BY arrival DESC, id DESC LIMIT 300", settings().mode === "live" ? 0 : 1, status, status, q, q, q, q));
  });
  const booking = (req) => byId(Number(req.params.id) || 0) || fail("not_found", 404);
  const full = (b) => ({ ...b, payments: paymentsOf(b.id), methods: paymentMethods(), events: eventsOf(b.id), can: actionsFor(b), doubts: doubtsAbout(b), checkin: get("SELECT data, created FROM checkins WHERE booking_id=?", b.id) || null });
  r.get("/bookings/:id", (req, res) => res.json(full(booking(req))));
  r.post("/quote", (req, res) => res.json(quote(req.body, { staff: true })));
  r.post("/bookings", (req, res) => res.json(full(createManual(req.body || {}, authorOf(req)))));
  r.post("/bookings/:id/preview", (req, res) => { const { row, ...plan } = planChange(booking(req), req.body || {}); res.json({ ...plan, total: row.total, units: row.units, lines: row.lines }); });
  r.post("/bookings/:id/:action", (req, res) => {
    const b = booking(req);
    const body = req.body || {};
    const author = authorOf(req);
    const actions = {
      confirm: () => confirmBooking(b, author, { checked: body.checked === true }),
      reject: () => rejectBooking(b, body, author),
      cancel: () => cancelBooking(b, { by: "house", refund: body.refund, reason: body.reason }, author),
      checkin: () => checkIn(b, author),
      checkout: () => checkOut(b, author),
      noshow: () => markNoShow(b, author),
      undo: () => undoStep(b, author),
      change: () => changeStay(b, body, author),
      contact: () => changeContact(b, body, author),
      payment: () => recordPayment(b, body, author),
      refund: () => recordRefund(b, body, author),
      correct: () => correctLine(b, body, author),
      note: () => { update("bookings", b.id, { staff_note: String(body.note || "").slice(0, 3000) }); logEvent(b.id, "note", author); },
    };
    (actions[Object.hasOwn(actions, req.params.action) ? req.params.action : ""] || (() => fail("not_found", 404)))();
    flushMail();
    res.json(full(byId(b.id)));
  });

  /* messages */
  r.get("/messages", (_req, res) => res.json(all("SELECT * FROM messages ORDER BY id DESC LIMIT 200")));
  r.post("/messages/:id/read", (req, res) => { run("UPDATE messages SET read=1 WHERE id=?", Number(req.params.id)); res.json({ ok: true }); });
  r.get("/outbox", (_req, res) => res.json(all("SELECT id, created, recipient, subject, html, sent, tries, error FROM outbox ORDER BY id DESC LIMIT 100")));

  /* settings, texts, photos */
  r.get("/settings", (_req, res) => { const { secret, seeded, ...s } = settings(); res.json(s); });
  r.put("/settings", (req, res) => {
    const entries = Object.entries(req.body || {}).filter(([k]) => Object.hasOwn(SETTINGS, k)).map(([k, v]) => [k, SETTINGS[k](v, k)]);
    transaction(() => entries.forEach(([k, v]) => saveSetting(k, v)));
    res.json({ ok: true });
  });
  r.put("/mode", (req, res) => {
    const mode = req.body?.mode === "live" ? "live" : "test";
    if (mode === "live" && checklist().some((c) => c.required && !c.ok)) fail("not_ready", 409);
    saveSetting("mode", mode);
    res.json({ ok: true });
  });
  r.post("/photos", express.raw({ type: "image/*", limit: "12mb" }), (req, res) => {
    const type = Buffer.isBuffer(req.body) && req.body.length > 12 && TYPES.find(([, is]) => is(req.body));
    if (!type) fail("image");
    const file = `${randomBytes(10).toString("hex")}.${type[0]}`;
    writeFileSync(path.join(env.dataDir, "uploads", file), req.body);
    res.json({ url: `/uploads/${file}` });
  });

  /* calendars */
  r.post("/sync", async (_req, res) => { await syncFeeds(); res.json(all("SELECT * FROM feeds ORDER BY id")); });
  r.get("/overlaps", (_req, res) => res.json(all("SELECT * FROM blocks WHERE echo=1 ORDER BY start")));

  /* exports */
  const range = (req) => [isDate(req.query.from) ? req.query.from : "2000-01-01", isDate(req.query.to) ? req.query.to : "2999-12-31"];
  const file = (res, name, body) => res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` }).send(body);
  r.get("/export/payments.csv", (req, res) => {
    const kinds = { deposit: "Acompte", payment: "Paiement", refund: "Remboursement" };
    const ways = { cash: "Espèces", transfer: "Virement", card: "Carte", other: "Autre" };
    const rows = all("SELECT p.*, b.ref, b.name, b.arrival, b.departure FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE b.test=? AND p.paid_on BETWEEN ? AND ? ORDER BY p.paid_on, p.id", settings().mode === "live" ? 0 : 1, ...range(req));
    file(res, "mirava-paiements.csv", csv([["Date", "Réservation", "Client", "Type", "Mode", "Montant MAD TTC", "Référence du paiement", "Note", "Dérogation", "Noté par", "Noté le", "Arrivée", "Départ"],
      ...rows.map((x) => [x.paid_on, x.ref, x.name, kinds[x.kind] + (x.corrects ? " (correction)" : ""), ways[x.method] || x.method, x.amount, x.reference, x.note, x.adjustment, x.author, x.created.slice(0, 16).replace("T", " "), x.arrival, x.departure])]));
  });
  r.get("/export/bookings.csv", (req, res) => {
    const rows = all("SELECT b.*, r.name room FROM stays b JOIN rooms r ON r.id=b.room_id WHERE b.test=? AND b.arrival BETWEEN ? AND ? ORDER BY b.arrival", settings().mode === "live" ? 0 : 1, ...range(req));
    file(res, "mirava-reservations.csv", csv([["Référence", "Statut", "Client", "E-mail", "Téléphone", "Profil", "Arrivée", "Départ", "Personnes", "Chambre", "Unités", "Hébergement MAD", "Activités MAD", "Remise MAD", "Total MAD TTC", "Payé MAD"],
      ...rows.map((b) => { const sum = (t) => b.lines.filter((l) => l.type === t).reduce((n, l) => n + l.amount, 0); return [b.ref, b.status, b.name, b.email, b.phone, b.profile, b.arrival, b.departure, b.guests, JSON.parse(typeof b.room === "string" ? b.room : JSON.stringify(b.room)).fr, b.units, sum("stay"), sum("extra"), sum("promo"), b.total, b.paid]; })]));
  });
  r.get("/export/backup.db", (_req, res) => res.download(backup()));

  /* editable tables */
  const table = (req) => (Object.hasOwn(TABLES, req.params.table) ? TABLES[req.params.table] : fail("not_found", 404));
  const rows = (name, t) => all(`SELECT * FROM ${name} ${t.where ? "WHERE " + t.where : ""} ORDER BY ${t.order}`);
  const clean = (t, body, id) => {
    const row = Object.fromEntries(Object.entries(t.fields).map(([k, check]) => [k, check(body?.[k], k)]));
    t.check?.(row, id, body?.force === true);
    return { ...row, ...t.saved };
  };
  r.get("/:table", (req, res) => res.json(rows(req.params.table, table(req))));
  r.post("/:table", (req, res) => { const t = table(req); insert(req.params.table, { ...clean(t, req.body), ...t.created?.() }); res.json(rows(req.params.table, t)); });
  r.put("/:table/:id", (req, res) => { const t = table(req); const id = Number(req.params.id); if (!update(req.params.table, id, clean(t, req.body, id))) fail("not_found", 404); res.json(rows(req.params.table, t)); });
  r.delete("/:table/:id", (req, res) => {
    const t = table(req);
    const id = Number(req.params.id);
    // Rooms and calendars with history stay: old bookings still point to them.
    if (req.params.table === "rooms" && ["bookings", "blocks", "feeds"].some((x) => get(`SELECT id FROM ${x} WHERE room_id=? LIMIT 1`, id))) fail("in_use", 409);
    run(`DELETE FROM ${req.params.table} WHERE id=?`, id);
    res.json(rows(req.params.table, t));
  });
  return r;
}
