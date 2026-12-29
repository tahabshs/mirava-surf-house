// Who the house is. These are the values the site starts with; the back office (Settings) replaces each of them.
// Nothing else in the code may name the house or its place: texts use {house}, {place} and the other words below.
import { LANGS } from "./langs.js";

const L = (en, fr, ar) => ({ en, fr, ar });
export const PROPERTY = {
  houseName: L("Mirava Surfhouse", "Mirava Surfhouse", "ميرافا"), // search results, e-mails, legal pages
  shortName: L("Mirava", "Mirava", "ميرافا"), // inside sentences
  place: L("Tamraght", "Tamraght", "تمراغت"),
  area: L("Agadir", "Agadir", "أكادير"), // nearest city, also the competent courts
  address: L("Tisaliouine, Tamraght, Aourir, Agadir, Morocco", "Tisaliouine, Tamraght, Aourir, Agadir, Maroc", "تيسالويين، تمراغت، أورير، أكادير، المغرب"),
  country: "MA",
  airport: L("Agadir Al Massira airport (AGA)", "l’aéroport Agadir Al Massira (AGA)", "مطار أكادير المسيرة (AGA)"),
  byCar: L("Follow the coast road from Agadir towards Taghazout. Tamraght comes just before it.", "Suivez la route côtière d’Agadir vers Taghazout. Tamraght est juste avant.", "اتبع الطريق الساحلية من أكادير نحو تغازوت. تمراغت قبلها مباشرة."),
  beachTrip: L("two minutes by car", "deux minutes en voiture", "دقيقتين بالسيارة"),
  latitude: null, longitude: null, // of the house; without them the map looks for the address
  seaLatitude: 30.51, seaLongitude: -9.7, // just offshore, for the wave forecast
  currency: "MAD",
  timeZone: "Africa/Casablanca",
  languages: ["en", "fr", "ar"], // the first one is used when a visitor's own language is not offered
  bookingLetters: "MIR", // before every booking number
  logoMark: "/assets/mark.webp", logoWord: "/assets/word.webp", // empty: the name is written instead
  shareImage: "/assets/og.jpg", // shown when a link is shared; empty: the sea at dawn
  facebook: "", tiktok: "",
};

/** One value of a text that exists in three languages. */
export const inLang = (v, lang) => v?.[lang] || LANGS.map((l) => v?.[l]).find(Boolean) || "";

const currencyNames = {}; // browsers take a while to prepare these names
export const currencyName = (code, lang) => (currencyNames[lang + code] ||= new Intl.DisplayNames(lang, { type: "currency" }).of(code));

/** The words a text may use between braces. */
export const wordsOf = (p, lang) => ({
  house: inLang(p.shortName, lang), houseFull: inLang(p.houseName, lang), place: inLang(p.place, lang), area: inLang(p.area, lang),
  addressLine: inLang(p.address, lang), airport: inLang(p.airport, lang), byCar: inLang(p.byCar, lang), beachTrip: inLang(p.beachTrip, lang),
  currencyName: currencyName(p.currency, lang),
});

/** Puts those words in. Others, such as {n}, are left for later. French writes "d’Imsouane" but "de Tamraght". */
export const putWords = (text, words) =>
  text.replace(/(\b[dD])e \{(\w+)\}/g, (m, d, k) => (/^[aeiouyàâéèêëîïôùûü]/i.test(words[k] ?? "") ? `${d}’${words[k]}` : m))
    .replace(/\{(\w+)\}/g, (m, k) => words[k] ?? m)
    .replace(/ ([?!:;»])/g, "\u00a0$1"); // French puts a space here, and the sign must not start a line

const LOCALES = { en: "en-GB", fr: "fr-FR", ar: "ar-MA" }; // Moroccan Arabic uses Western digits
const amounts = {};
export const formatMoney = (n, lang, currency) => `${(amounts[lang] ||= new Intl.NumberFormat(LOCALES[lang])).format(n)} ${lang === "ar" && currency === "MAD" ? "درهم" : currency}`;

/** "Casa Olas" -> "casa-olas", for file names. */
export const slugOf = (p) => inLang(p.shortName, "en").normalize("NFD").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_]+/g, "-") || "house";
