import { formatMoney as money } from "../../shared/property.js";
import { site } from "./site.js";

// Moroccan Arabic uses Western digits
const locale = (lang) => (lang === "ar" ? "ar-MA" : lang);
export const formatNumber = (v, lang, digits = 0) =>
  v.toLocaleString(locale(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const formatMetres = (v, lang) => `${formatNumber(v, lang, 1)} m`;

/** API times are already local to Morocco, so read them as if UTC to avoid a second shift. */
const asDate = (iso) => new Date(iso + ":00Z");
export const formatWhen = (iso, lang) =>
  asDate(iso).toLocaleString(locale(lang), { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
export const formatDay = (iso, lang) => asDate(iso).toLocaleDateString(locale(lang), { weekday: "short", timeZone: "UTC" });

/** Between two parts of a sentence. Arabic has its own comma. */
export const comma = (lang) => (lang === "ar" ? "، " : ", ");

/* ---------- plain dates ("2027-01-04") and money ---------- */
const plain = (d) => new Date(d + "T00:00:00Z");
export const formatDate = (d, lang, options = { weekday: "short", day: "numeric", month: "short" }) =>
  plain(d).toLocaleDateString(lang === "en" ? "en-GB" : locale(lang), { ...options, timeZone: "UTC" });
export const formatMoney = (n, lang) => money(n, lang, site.property.currency);
export const formatEuro = (n, rate, lang) =>
  (n / rate).toLocaleString(lang === "en" ? "en-GB" : locale(lang), { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
