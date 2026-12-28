import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import express from "express";
import { insert, now, run, settings } from "./db.js";
import { env } from "./env.js";
import { ApiError, availability, byKey, cancelBooking, createBooking, expireHolds, fail, guestView, paymentMethod, purgeCheckins, quote, saveCheckin, validEmail } from "./bookings.js";
import { cmiCallback, cmiForm, demoPayment } from "./payments.js";
import { exportFeed, stayCalendar, syncFeeds } from "./ical.js";
import { flushMail, mailMessage, mailStatus, rememberBase } from "./mail.js";
import { adminRouter, backup } from "./admin.js";
import { publicSite, renderHtml, sitemap } from "./site.js";
import { fetchWaves } from "../shared/waves.js";
import { addDays, isDate, nightsBetween, todayInMorocco } from "../shared/stay.js";
import { parsePath } from "../shared/pages.js";

const COAST = { lat: 30.51, lon: -9.7 }; // just offshore of Tamraght
let waves = null;
let wavesLoading = null;
/** One forecast request serves every visitor for 15 minutes. */
async function getWaves() {
  if (waves && Date.now() - waves.saved < 15 * 6e4) return waves;
  wavesLoading ||= fetchWaves(COAST, env.waveKey).then((w) => (waves = w)).finally(() => { wavesLoading = null; });
  try { return await wavesLoading; } catch (error) {
    if (waves && Date.now() - waves.saved < 6 * 36e5) return waves; // slightly old beats nothing
    throw error;
  }
}

/** At most `max` calls per visitor in a sliding window. */
function limit(max, minutes) {
  const seen = new Map();
  setInterval(() => seen.clear(), 36e5).unref();
  return (req, _res, next) => {
    const recent = (seen.get(req.ip) || []).filter((t) => t > Date.now() - minutes * 6e4);
    if (recent.length >= max) fail("too_many", 429);
    seen.set(req.ip, [...recent, Date.now()]);
    next();
  };
}
const baseOf = (req) => env.siteUrl || `${req.protocol}://${req.get("host")}`;

export function createApp({ dist } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxy ? 1 : false);
  app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "SAMEORIGIN" });
    if (req.secure) res.set("Strict-Transport-Security", "max-age=31536000");
    rememberBase(baseOf(req));
    next();
  });

  const api = express.Router();
  api.use(express.json({ limit: "400kb" }));
  api.use(express.urlencoded({ extended: false, limit: "100kb" }));

  api.get("/site", (_req, res) => res.set("Cache-Control", "no-store").json(publicSite()));
  api.get("/waves", async (_req, res) => {
    const w = await getWaves().catch(() => fail("waves", 503));
    res.set("Cache-Control", "public, max-age=300").json(w);
  });
  api.get("/availability", (req, res) => {
    const from = isDate(req.query.from) && req.query.from > todayInMorocco() ? req.query.from : todayInMorocco();
    const to = isDate(req.query.to) && req.query.to > from ? req.query.to : addDays(from, 62);
    if (nightsBetween(from, to) > 400) fail("dates");
    res.set("Cache-Control", "no-store").json({ from, to, rooms: availability(from, to) });
  });
  api.post("/quote", (req, res) => res.json(quote(req.body || {})));

  const start = (b, req) =>
    b.status !== "pending" ? { type: "done" } : paymentMethod() === "cmi" ? cmiForm(b, baseOf(req)) : { type: "demo" };
  api.post("/bookings", limit(8, 15), (req, res) => {
    if (req.body?.website) fail("invalid"); // hidden field that only robots fill in
    const b = createBooking(req.body || {});
    flushMail();
    res.json({ ref: b.ref, key: b.token, next: start(b, req) });
  });
  const mine = (req) => byKey(req.params.ref, req.query.key || req.body?.key);
  api.get("/bookings/:ref", limit(120, 5), (req, res) => { expireHolds(); res.set("Cache-Control", "no-store").json(guestView(mine(req))); });
  api.post("/bookings/:ref/pay", limit(20, 15), (req, res) => {
    const b = mine(req);
    if (b.status !== "pending" || b.hold_until <= now()) fail("not_active", 409);
    res.json(start(b, req));
  });
  api.post("/bookings/:ref/demo-pay", (req, res) => { const b = demoPayment(mine(req), req.body.accept === true); flushMail(); res.json(guestView(b)); });
  api.post("/bookings/:ref/cancel", (req, res) => { const b = cancelBooking(mine(req), { by: "guest" }); flushMail(); res.json(guestView(b)); });
  api.post("/bookings/:ref/checkin", (req, res) => { const b = mine(req); saveCheckin(b, req.body.guests); res.json(guestView(b)); });
  api.get("/bookings/:ref/calendar.ics", (req, res) => res.set({ "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="mirava.ics"' }).send(stayCalendar(mine(req))));

  api.post("/pay/cmi/callback", (req, res) => { const answer = cmiCallback(req.body || {}); flushMail(); res.type("text/plain").send(answer); });
  // The bank sends the guest back with a POST; only the signed callback above confirms anything.
  api.all("/pay/cmi/return", (req, res) => {
    const b = byKey(req.query.ref, req.query.key);
    res.redirect(303, `/${b.lang}/booking?ref=${b.ref}&key=${b.token}&paid=1`);
  });

  api.post("/message", limit(6, 15), (req, res) => {
    const { subject, email, fields, trap } = req.body || {};
    if (trap) return res.json({ stored: true, emailed: true });
    if (!validEmail(String(email || "")) || !fields || typeof fields !== "object") fail("invalid");
    const rows = Object.fromEntries(Object.entries(fields).slice(0, 20).map(([k, v]) => [String(k).slice(0, 80), String(v).slice(0, 4000)]));
    const message = { subject: String(subject || "Message").replace(/[\r\n]+/g, " ").slice(0, 200), email: String(email), fields: rows };
    insert("messages", { ...message, created: now() });
    const emailed = mailStatus().configured && Boolean(settings().email);
    if (emailed) { mailMessage(message); flushMail(); }
    res.json({ stored: true, emailed });
  });
  api.post("/visit", limit(120, 5), (req, res) => {
    // Counts pages, not people: no cookie, no address, nothing personal.
    const { lang, page } = parsePath(String(req.body?.path || ""));
    if (lang && page !== null && !/bot|crawl|spider|headless/i.test(req.get("user-agent") || "bot"))
      run("INSERT INTO visits (day, page, lang, count) VALUES (?,?,?,1) ON CONFLICT(day, page, lang) DO UPDATE SET count=count+1", todayInMorocco(), page || "home", lang);
    res.status(204).end();
  });
  api.use("/admin", adminRouter());
  api.use(() => fail("not_found", 404));
  app.use("/api", api);

  app.get("/calendar/:file", (req, res) => {
    const feed = exportFeed(req.params.file.replace(/\.ics$/, ""));
    if (!feed) return res.status(404).end();
    res.set({ "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" }).send(feed);
  });
  app.use("/uploads", express.static(path.join(env.dataDir, "uploads"), { immutable: true, maxAge: "365d", index: false }), (_req, res) => res.status(404).end());

  if (dist) {
    const template = readFileSync(path.join(dist, "index.html"), "utf8");
    app.get("/robots.txt", (req, res) => res.type("text/plain").send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseOf(req)}/sitemap.xml\n`));
    app.get("/sitemap.xml", (req, res) => res.type("application/xml").send(sitemap(baseOf(req))));
    app.use("/assets", express.static(path.join(dist, "assets"), { maxAge: "7d", index: false }), (_req, res) => res.status(404).end());
    app.use(express.static(dist, { index: false }));
    app.get("/{*any}", (req, res) => {
      const { page } = parsePath(req.path);
      res.status(page === null ? 404 : 200).set("Cache-Control", "no-cache").type("html").send(renderHtml(template, req.originalUrl, baseOf(req)));
    });
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.code, ...error.extra });
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: "invalid" });
    console.error(error);
    res.status(500).json({ error: "server" });
  });
  return app;
}

/** Jobs that keep the house in order. Returns a function that stops them. */
export function startJobs() {
  mkdirSync(path.join(env.dataDir, "backups"), { recursive: true });
  const safely = (work) => async () => { try { await work(); } catch (error) { console.error(error); } };
  const daily = safely(() => { purgeCheckins(); if (!existsSync(path.join(env.dataDir, "backups", `mirava-${todayInMorocco()}.db`))) backup(); });
  const timers = [
    setInterval(safely(() => { expireHolds(); return flushMail(); }), 3e4),
    setInterval(safely(() => syncFeeds()), 15 * 6e4),
    setInterval(daily, 36e5),
  ];
  daily();
  safely(() => syncFeeds())();
  return () => timers.forEach(clearInterval);
}
