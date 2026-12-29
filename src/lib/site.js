import { PROPERTY, wordsOf, putWords } from "../../shared/property.js";
import { setTimeZone } from "../../shared/stay.js";

/**
 * Rooms, prices, texts and photos set in the back office. The server writes them into the page.
 * When the site is hosted without its server, `online` is false and the bundled content is used.
 */
const EMPTY = {
  property: PROPERTY,
  mode: "test", waves: false, rooms: [], activities: [], events: [], seasons: [], hasPromos: false,
  rules: { minNights: 4, minNightsMoroccan: 2, depositPercent: 30, euroRate: 10.8, policy: [], requestHours: 48, idRetentionDays: 365 },
  contact: {}, hours: {}, company: {}, texts: {}, photos: {},
};
const data = typeof document !== "undefined" ? document.getElementById("site-data") : null;
const given = data ? JSON.parse(data.textContent) : null;
export const site = { ...EMPTY, ...given, online: Boolean(given) };
setTimeZone(site.property.timeZone);
/** The name, place and so on, as texts use them. */
export const words = (lang) => wordsOf(site.property, lang);
/** After the back office changed the property, so that it shows without reloading. */
export function refreshProperty(values) {
  for (const k of Object.keys(PROPERTY)) if (k in values) site.property[k] = values[k];
  setTimeZone(site.property.timeZone);
}

/** A picture by its slot name ("s1" is /assets/s1.jpg) unless the back office replaced it. */
export const photo = (slot) => site.photos[slot] || `/assets/${slot}.jpg`;
/** True while a slot still shows a mood image rather than a real photo of the house. */
export const isMood = (slot) => !site.photos[slot];

/** Copies `tree` with the back-office texts and the house's own words put in place. Keys look like "hero.h.0". */
export function withTexts(tree, lang, prefix = "") {
  const texts = site.texts[lang] || {}, own = words(lang);
  const visit = (node, path) => {
    if (typeof node === "string") return putWords(texts[path] || node, own);
    if (Array.isArray(node)) return node.map((x, i) => visit(x, `${path}.${i}`));
    if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, visit(v, path ? `${path}.${k}` : k)]));
    return node;
  };
  return visit(tree, prefix);
}

export class ApiError extends Error {
  constructor(code, data = {}) { super(code); this.code = code; this.data = data; }
}
export async function api(path, { method, body, signal } = {}) {
  const r = await fetch("/api" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body && JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(20000),
  }).catch((error) => { throw error.name === "AbortError" ? error : new ApiError("network"); });
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok || (data === null && r.status !== 204)) throw new ApiError(data?.error || "server", data || {});
  return data;
}
