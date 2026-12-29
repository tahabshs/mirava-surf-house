import { formatMoney as money } from "../../shared/property.js";
import { site } from "./site.js";

// Moroccan Arabic uses Western digits
const locale = (lang) => (lang === "ar" ? "ar-MA" : lang);
/** Preparing a format is slow and the calendar writes hundreds of dates, so each one is prepared once. */
const formats = {};
const format = (Kind, language, options) => (formats[Kind.name + language + JSON.stringify(options)] ||= new Kind(language, options));
export const formatNumber = (v, lang, digits = 0) => format(Intl.NumberFormat, locale(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
export const formatMetres = (v, lang) => `${formatNumber(v, lang, 1)} m`;

/** API times are already local to Morocco, so read them as if UTC to avoid a second shift. */
const asDate = (iso) => new Date(iso + ":00Z");
export const formatWhen = (iso, lang) =>
  format(Intl.DateTimeFormat, locale(lang), { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(asDate(iso));
export const formatDay = (iso, lang) => format(Intl.DateTimeFormat, locale(lang), { weekday: "short", timeZone: "UTC" }).format(asDate(iso));

/** Between two parts of a sentence. Arabic has its own comma. */
export const comma = (lang) => (lang === "ar" ? "، " : ", ");

/* ---------- plain dates ("2027-01-04") and money ---------- */
const plain = (d) => new Date(d + "T00:00:00Z");
export const formatDate = (d, lang, options = { weekday: "short", day: "numeric", month: "short" }) =>
  format(Intl.DateTimeFormat, lang === "en" ? "en-GB" : locale(lang), { ...options, timeZone: "UTC" }).format(plain(d));
export const formatMoney = (n, lang) => money(n, lang, site.property.currency);
export const formatEuro = (n, rate, lang) =>
  format(Intl.NumberFormat, lang === "en" ? "en-GB" : locale(lang), { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n / rate);
