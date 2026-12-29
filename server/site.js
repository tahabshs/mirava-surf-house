// What the public page needs to know, and the HTML it arrives in.
import { all, get, settings } from "./db.js";
import { env } from "./env.js";
import { todayInMorocco } from "../shared/stay.js";
import { HIDDEN, LANGS, PAGES, pageTitle, parsePath, pathTo } from "../shared/pages.js";

/** Open-Meteo's free service is for non-commercial use: a site open to real guests needs a paid key. */
export const wavesAllowed = () => settings().mode !== "live" || Boolean(env.waveKey);

export function publicSite() {
  const s = settings();
  return {
    mode: s.mode, waves: wavesAllowed(),
    rooms: all("SELECT id, kind, units, capacity, price, bath, name, text, photos, facilities FROM rooms WHERE active=1 ORDER BY sort, id"),
    activities: all("SELECT id, category, price, unit, moment, name, text FROM activities WHERE active=1 ORDER BY sort, id"),
    events: all("SELECT id, date, time, title, text FROM events WHERE date>=? ORDER BY date, time LIMIT 40", todayInMorocco()),
    seasons: all("SELECT id, name, start, end, percent, prices FROM seasons ORDER BY start"),
    hasPromos: Boolean(get("SELECT id FROM promos WHERE active=1 LIMIT 1")),
    rules: { minNights: s.minNights, minNightsMoroccan: s.minNightsMoroccan, depositPercent: s.depositPercent, euroRate: s.euroRate, policy: s.policy, requestHours: s.requestHours, idRetentionDays: s.idRetentionDays },
    contact: { email: s.email, whatsapp: s.whatsapp, instagram: s.instagram, phone: s.phone },
    hours: { checkIn: s.checkIn, checkOut: s.checkOut, restaurant: s.restaurantHours, buffet: s.buffetHours },
    company: s.company,
    texts: s.texts || {},
    photos: s.photos || {},
  };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");

/** Fills the page template for one address: language, title, description, alternates, business card, data. */
export function renderHtml(template, url, base) {
  const { pathname } = new URL(url, "http://x");
  const { lang: found, page } = parsePath(pathname);
  const lang = found || "en";
  const known = page !== null && page !== "admin";
  const [, description] = PAGES[known ? page : ""][lang];
  const title = page === "admin" ? "Mirava back office" : pageTitle(known ? page : "", lang);
  const s = publicSite();
  const listed = known && !HIDDEN.includes(page);
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    listed ? "" : `<meta name="robots" content="noindex" />`,
    ...(listed ? [
      `<link rel="canonical" href="${esc(base + pathTo(lang, page))}" />`,
      ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(base + pathTo(l, page))}" />`),
      `<link rel="alternate" hreflang="x-default" href="${esc(base + pathTo("en", page))}" />`,
    ] : []),
    page === "" ? `<link rel="preload" as="image" href="/assets/poster.jpg" />` : "",
    `<meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(description)}" /><meta property="og:type" content="website" /><meta property="og:image" content="${esc(base)}/assets/og.jpg" />`,
    page === "" ? `<script type="application/ld+json">${json({
      "@context": "https://schema.org", "@type": "LodgingBusiness", name: "MIRAVA Surfhouse", url: base, image: `${base}/assets/og.jpg`,
      address: { "@type": "PostalAddress", streetAddress: "Tisaliouine", addressLocality: "Tamraght, Aourir", addressRegion: "Agadir Ida-Outanane", addressCountry: "MA" },
      ...(s.contact.phone && { telephone: s.contact.phone }), ...(s.contact.email && { email: s.contact.email }), ...(s.contact.instagram && { sameAs: [s.contact.instagram] }),
    })}</script>` : "",
    page === "admin" ? "" : `<script type="application/json" id="site-data">${json(s)}</script>`,
  ].join("\n");
  return template
    .replace(/<html[^>]*>/, `<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`)
    .replace(/<!--head-->[\s\S]*?<!--\/head-->/, () => head);
}

export const sitemap = (base) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(PAGES).filter((p) => !HIDDEN.includes(p)).flatMap((p) => LANGS.map((l) => `<url><loc>${base}${pathTo(l, p)}</loc>${LANGS.map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${base}${pathTo(x, p)}"/>`).join("")}</url>`)).join("\n")}
</urlset>`;
