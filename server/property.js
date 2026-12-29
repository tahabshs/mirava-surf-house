// The house as the back office describes it, for everything the server writes: pages, e-mails, calendars, exports.
import { formatMoney, inLang, PROPERTY, wordsOf } from "../shared/property.js";
import { settings } from "./db.js";
import { env } from "./env.js";

export const property = () => { const s = settings(); return Object.fromEntries(Object.keys(PROPERTY).map((k) => [k, s[k]])); };
export const words = (lang) => wordsOf(settings(), lang);
export const money = (n, lang) => formatMoney(n, lang, settings().currency);
/** The house's name in its main language, as a sender or an author. */
export const houseName = () => inLang(settings().houseName, settings().languages[0]);
/** The language asked for if the house offers it, otherwise its main one. */
export const offered = (lang) => { const { languages } = settings(); return languages.includes(lang) ? lang : languages[0]; };
/** The site's own domain, for identifiers inside e-mails and calendars. */
export const domain = env.siteUrl && URL.canParse(env.siteUrl) ? new URL(env.siteUrl).hostname : "house.local";
