import { readFileSync } from "node:fs";
import path from "node:path";
import express from "express";
import { get, insert, now, run, settings } from "./db.js";
import { env } from "./env.js";
import { ApiError, availability, byKey, createBooking, fail, guestView, purgeCheckins, quote, saveCheckin, validEmail } from "./bookings.js";
import { cancelBooking, expireHolds } from "./lifecycle.js";
import { exportFeed, feedsResting, stayCalendar, syncFeeds } from "./ical.js";
import { flushMail, mailMessage, mailReady, mailResting, purgeMail, sendReminders } from "./mail.js";
import { adminRouter, purgePhotos } from "./admin.js";
import { backupIfDue, backupResting } from "./backup.js";
import { holdFolder } from "./lock.js";
import { logError } from "./log.js";
import { hasPeople, purgeSessions } from "./accounts.js";
import { inlineScripts, sameOrigin, securityHeaders } from "./headers.js";
import { purgeGuests } from "./guests.js";
import { purgeActivity } from "./history.js";
import { limit, visitorOf } from "./limits.js";
import { offered } from "./property.js";
import { publicSite, renderHtml, sitemap, wavesAllowed } from "./site.js";
import { fetchWaves } from "../shared/waves.js";
import { addDays, isDate, nightsBetween, todayHere } from "../shared/stay.js";
import { parsePath, pathTo } from "../shared/pages.js";
import { slugOf } from "../shared/property.js";

let waves = null;
let wavesLoading = null;
let wavesFailed = 0;
/** One forecast request serves every visitor for 15 minutes. */
async function getWaves() {
  if (!wavesAllowed()) fail("waves_off", 404);
  const { seaLatitude: lat, seaLongitude: lon, timeZone } = settings();
  const point = `${lat},${lon},${timeZone}`;
  if (waves?.point !== point) waves = null;
  if (waves && Date.now() - waves.saved < 15 * 6e4) return waves;
  if (Date.now() - wavesFailed > 6e4) wavesLoading ||= fetchWaves({ lat, lon, timeZone }, env.waveKey).then((w) => (waves = { ...w, point })).catch((error) => { wavesFailed = Date.now(); throw error; }).finally(() => { wavesLoading = null; });
  try { return await (wavesLoading || fail("waves", 503)); } catch (error) {
    if (waves && Date.now() - waves.saved < 6 * 36e5) return waves; // slightly old beats nothing
    throw error;
  }
}

/** Only for the page being answered. Links in e-mails never use it. */
const baseOf = (req) => env.siteUrl || `${req.protocol}://${req.get("host")}`;

export function createApp({ dist } = {}) {
  const app = express();
  const template = dist && readFileSync(path.join(dist, "index.html"), "utf8");
  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxy ? 1 : false);
  app.use(securityHeaders(template ? inlineScripts(template) : []));

  const api = express.Router();
  api.use(sameOrigin, express.json({ limit: "400kb" }), (req, _res, next) => { // a body is always an object, even when nothing was sent
    if (!Buffer.isBuffer(req.body)) req.body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    next();
  });

  /** For the host and for monitoring: answers 200 only when the database does. */
  api.get("/health", (_req, res) => { get("SELECT COUNT(*) n FROM settings"); res.set("Cache-Control", "no-store").json({ ok: true }); });
  api.get("/site", limit(120, 5), (_req, res) => res.set("Cache-Control", "no-store").json(publicSite()));
  api.get("/waves", limit(60, 5), async (_req, res) => {
    const w = await getWaves().catch((error) => { throw error instanceof ApiError ? error : new ApiError("waves", 503); });
    res.set("Cache-Control", "public, max-age=300").json(w);
  });
  api.get("/availability", limit(120, 5), (req, res) => {
    const from = isDate(req.query.from) && req.query.from > todayHere() ? req.query.from : todayHere();
    const to = isDate(req.query.to) && req.query.to > from ? req.query.to : addDays(from, 62);
    if (nightsBetween(from, to) > 400) fail("dates");
    res.set("Cache-Control", "no-store").json({ from, to, rooms: availability(from, to) });
  });
  api.post("/quote", limit(240, 5), (req, res) => res.json(quote(req.body)));

  api.post("/bookings", limit(8, 15), (req, res) => {
    if (req.body.website) fail("invalid"); // hidden field that only robots fill in
    const b = createBooking(req.body, { address: visitorOf(req.ip) });
    flushMail();
    res.json({ ref: b.ref, key: b.token });
  });
  const mine = (req) => byKey(req.params.ref, req.query.key || req.body.key);
  api.get("/bookings/:ref", limit(120, 5), (req, res) => { expireHolds(); res.set("Cache-Control", "no-store").json(guestView(mine(req))); });
  api.post("/bookings/:ref/cancel", limit(20, 15), (req, res) => { const b = cancelBooking(mine(req), { by: "guest", reason: req.body.reason }); flushMail(); res.json(guestView(b)); });
  api.post("/bookings/:ref/checkin", limit(20, 15), (req, res) => { const b = mine(req); saveCheckin(b, req.body.guests); res.json(guestView(b)); });
  api.get("/bookings/:ref/calendar.ics", limit(60, 5), (req, res) => res.set({ "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${slugOf(settings())}.ics"` }).send(stayCalendar(mine(req))));

  api.post("/message", limit(6, 15), (req, res) => {
    const { subject, email, fields, trap } = req.body;
    if (trap) return res.json({ stored: true, emailed: true });
    if (!validEmail(String(email || "")) || !fields || typeof fields !== "object") fail("invalid");
    const rows = Object.fromEntries(Object.entries(fields).slice(0, 20).map(([k, v]) => [String(k).slice(0, 80), String(v).slice(0, 4000)]));
    const message = { subject: String(subject || "Message").replace(/[\r\n]+/g, " ").slice(0, 200), email: String(email), fields: rows };
    insert("messages", { ...message, created: now() });
    const emailed = mailReady() && Boolean(settings().email);
    if (emailed) { mailMessage(message); flushMail(); }
    res.json({ stored: true, emailed });
  });
  api.post("/visit", limit(120, 5), (req, res) => {
    // Counts pages, not people: no cookie, no address, nothing personal.
    const { lang, page } = parsePath(String(req.body.path || ""));
    if (lang && page !== null && !/bot|crawl|spider|headless/i.test(req.get("user-agent") || "bot"))
      run("INSERT INTO visits (day, page, lang, count) VALUES (?,?,?,1) ON CONFLICT(day, page, lang) DO UPDATE SET count=count+1", todayHere(), page || "home", lang);
    res.status(204).end();
  });
  api.use("/admin", adminRouter());
  api.use(() => fail("not_found", 404));
  app.use("/api", api);

  app.get("/calendar/:file", limit(60, 5), (req, res) => {
    const feed = exportFeed(req.params.file.replace(/\.ics$/, ""));
    if (!feed) return res.status(404).end();
    res.set({ "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" }).send(feed);
  });
  app.use("/uploads", express.static(path.join(env.dataDir, "uploads"), { immutable: true, maxAge: "365d", index: false }), (_req, res) => res.status(404).end());

  if (dist) {
    app.get("/robots.txt", (req, res) => res.type("text/plain").send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseOf(req)}/sitemap.xml\n`));
    app.get("/sitemap.xml", (req, res) => res.type("application/xml").send(sitemap(baseOf(req))));
    app.use("/assets", express.static(path.join(dist, "assets"), { maxAge: "7d", index: false }), (_req, res) => res.status(404).end());
    app.use(express.static(dist, { index: false }));
    app.get("/{*any}", (req, res) => {
      const { lang, page } = parsePath(req.path);
      if (lang && offered(lang) !== lang) return res.redirect(302, pathTo(offered(lang), page ?? ""));
      res.status(page === null ? 404 : 200).set("Cache-Control", "no-cache").type("html").send(renderHtml(template, req.originalUrl, baseOf(req)));
    });
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.code, ...error.extra });
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: "invalid" });
    logError(`${req.method} ${req.baseUrl}${req.path}`, error);
    res.status(500).json({ error: "server" });
  });
  return app;
}

/** Jobs that keep the house in order. Returns a function that stops them, and waits for what is under way. */
export function startJobs() {
  const letGo = holdFolder(env.dataDir);
  if (!letGo) throw Object.assign(new Error("The data folder is in use"), { code: "in_use" });
  if (!hasPeople()) console.log('\n  Nobody can open the back office yet. Create the first account:\n  npm run owner <sign-in name> "<full name>"\n');
  /** A job that fails says so and does not stop the others. */
  const safely = (name, work) => async () => { try { await work(); } catch (error) { logError(name, error); } };
  const minute = safely("Every 30 seconds", () => { expireHolds(); sendReminders(); return flushMail(); });
  const hour = async () => {
    for (const [name, work] of Object.entries({ purgeCheckins, purgeSessions, purgeActivity, purgeGuests, purgeMail, purgePhotos, backupIfDue })) await safely(name, work)();
  };
  const calendars = safely("Calendars", syncFeeds);
  const timers = [setInterval(minute, 3e4), setInterval(calendars, 15 * 6e4), setInterval(hour, 36e5)];
  hour();
  calendars();
  return async () => {
    timers.forEach(clearInterval);
    await Promise.allSettled([mailResting(), feedsResting(), backupResting()]);
    letGo();
  };
}
