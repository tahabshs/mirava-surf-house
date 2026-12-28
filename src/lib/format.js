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
