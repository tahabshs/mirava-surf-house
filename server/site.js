// What the public page needs to know, and the HTML it arrives in.
import { all, get, settings } from "./db.js";
import { env } from "./env.js";
import { offered, property, words } from "./property.js";
import { todayHere } from "../shared/stay.js";
import { HIDDEN, PAGES, pageMeta, parsePath, pathTo } from "../shared/pages.js";

/** Open-Meteo's free service is for non-commercial use: a site open to real guests needs a paid key. */
export const wavesAllowed = () => settings().mode !== "live" || Boolean(env.waveKey);

export function publicSite() {
  const s = settings();
  return {
    mode: s.mode, waves: wavesAllowed(), property: property(),
    rooms: all("SELECT id, kind, units, capacity, price, bath, name, text, photos, facilities FROM rooms WHERE active=1 ORDER BY sort, id"),
    activities: all("SELECT id, category, price, unit, moment, name, text FROM activities WHERE active=1 ORDER BY sort, id"),
    events: all("SELECT id, date, time, title, text FROM events WHERE date>=? ORDER BY date, time LIMIT 40", todayHere()),
    seasons: all("SELECT id, name, start, end, percent, prices FROM seasons ORDER BY start"),
    hasPromos: Boolean(get("SELECT id FROM promos WHERE active=1 LIMIT 1")),
    rules: { minNights: s.minNights, minNightsMoroccan: s.minNightsMoroccan, depositPercent: s.depositPercent, euroRate: s.currency === "EUR" ? 0 : s.euroRate, policy: s.policy, requestHours: s.requestHours, idRetentionDays: s.idRetentionDays },
    contact: { email: s.email, whatsapp: s.whatsapp, instagram: s.instagram, facebook: s.facebook, tiktok: s.tiktok, phone: s.phone },
    hours: { checkIn: s.checkIn, checkOut: s.checkOut, restaurant: s.restaurantHours, buffet: s.buffetHours },
    company: s.company,
    texts: s.texts || {},
    photos: s.photos || {},
  };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");

/** Without a logo, the browser tab shows the first letter of the name. */
const initialIcon = (name) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#04222b"/><text x="16" y="23" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="20" fill="#ffb071">${esc([...name][0] || "")}</text></svg>`)}`;

/** Fills the page template for one address: language, title, description, alternates, business card, data. */
export function renderHtml(template, url, base) {
  const { pathname } = new URL(url, "http://x");
  const { lang: found, page } = parsePath(pathname);
  const lang = offered(found);
  const known = page !== null && page !== "admin";
  const s = publicSite();
  const p = s.property;
  const w = words(lang);
  const meta = pageMeta(known ? page : "", lang, s);
  const [title, description] = page === "admin" ? [`${w.house} back office`, ""] : [meta.title, meta.description];
  const card = p.shareImage || s.photos.poster || "/assets/poster.jpg";
  const social = [s.contact.instagram, s.contact.facebook, s.contact.tiktok].filter(Boolean);
  const listed = known && !HIDDEN.includes(page);
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    listed ? "" : `<meta name="robots" content="noindex" />`,
    ...(listed ? [
      `<link rel="canonical" href="${esc(base + pathTo(lang, page))}" />`,
      ...p.languages.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(base + pathTo(l, page))}" />`),
      `<link rel="alternate" hreflang="x-default" href="${esc(base + pathTo(p.languages[0], page))}" />`,
    ] : []),
    `<link rel="icon" href="${esc(p.logoMark || initialIcon(w.house))}" />`,
    page === "" ? `<link rel="preload" as="image" href="${esc(s.photos.poster || "/assets/poster.jpg")}" />` : "",
    `<meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(description)}" /><meta property="og:type" content="website" /><meta property="og:image" content="${esc(base + card)}" /><meta property="og:site_name" content="${esc(w.houseFull)}" />`,
    page === "" ? `<script type="application/ld+json">${json({
      "@context": "https://schema.org", "@type": "LodgingBusiness", name: w.houseFull, url: base, image: base + card,
      address: { "@type": "PostalAddress", streetAddress: w.addressLine, addressLocality: w.place, addressRegion: w.area, addressCountry: p.country },
      ...(p.latitude !== null && p.longitude !== null && { geo: { "@type": "GeoCoordinates", latitude: p.latitude, longitude: p.longitude } }), currenciesAccepted: p.currency,
      ...(s.contact.phone && { telephone: s.contact.phone }), ...(s.contact.email && { email: s.contact.email }), ...(social.length && { sameAs: social }),
    })}</script>` : "",
    `<script type="application/json" id="site-data">${json(s)}</script>`,
  ].join("\n");
  // What shows while the scripts are read. The opening curtain (Intro.jsx) goes on from there.
  const look = `<div class="first-look">${p.logoMark ? `<img src="${esc(p.logoMark)}" alt="" />` : `<span class="display">${esc(w.house)}</span>`}</div>`;
  return template
    .replace("<!--look-->", () => look)
    .replace(/<html[^>]*>/, `<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`)
    .replace(/<!--head-->[\s\S]*?<!--\/head-->/, () => head);
}

export const sitemap = (base) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(PAGES).filter((p) => !HIDDEN.includes(p)).flatMap((p) => property().languages.map((l, _, list) => `<url><loc>${base}${pathTo(l, p)}</loc>${list.map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${base}${pathTo(x, p)}"/>`).join("")}</url>`)).join("\n")}
</urlset>`;
