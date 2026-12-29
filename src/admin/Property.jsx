import { currencyName } from "../../shared/property.js";
import { LANGS } from "../../shared/langs.js";
import { Box, Field, PhotoButton, useAdmin, useTr } from "./kit.jsx";

const LANGUAGE = { en: ["English", "Anglais"], fr: ["French", "Français"], ar: ["Arabic", "Arabe"] };

/** Which languages guests may choose, and the main one, which comes first in the list. */
function Languages({ value, onChange }) {
  const tr = useTr();
  const name = (l) => tr(...LANGUAGE[l]);
  const toggle = (l) => onChange(value.includes(l) ? value.filter((x) => x !== l) : [...value, l]);
  return (
    <fieldset className="sm:col-span-full">
      <legend className="mb-1 block text-sm font-semibold">{tr("Languages of the site", "Langues du site")}</legend>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {LANGS.map((l) => <label key={l} className="flex items-center gap-2"><input type="checkbox" checked={value.includes(l)} disabled={value.length === 1 && value[0] === l} onChange={() => toggle(l)} className="h-5 w-5 accent-ink" />{name(l)}</label>)}
        <div className="min-w-40"><Field f={{ k: "mainLanguage", label: tr("Main language", "Langue principale"), type: "select", options: value.map((l) => [l, name(l)]) }} value={value[0]} onChange={(l) => onChange([l, ...value.filter((x) => x !== l)])} /></div>
      </div>
      <p className="mt-1 text-xs text-ink/75">{tr("The main language is used when a visitor’s own language is not offered.", "La langue principale sert quand celle du visiteur n’est pas proposée.")}</p>
    </fieldset>
  );
}

/** A picture that may be missing: the site then does something else, said in `without`. */
function Picture({ label, without, value, onChange, dark = true }) {
  const tr = useTr();
  return (
    <div>
      <p className="mb-1 text-sm font-semibold">{label}</p>
      <div className={`grid h-28 place-items-center rounded p-4 ${dark ? "bg-ink text-foam" : "bg-foam"}`}>{value ? <img src={value} alt="" className="max-h-20 max-w-full" /> : <span className="text-center text-sm">{without}</span>}</div>
      <div className="mt-2 flex flex-wrap items-center gap-3"><PhotoButton onDone={onChange}>{tr("Choose a picture", "Choisir une image")}</PhotoButton>{value && <button type="button" onClick={() => onChange("")} className="text-sm underline">{tr("Remove", "Retirer")}</button>}</div>
    </div>
  );
}

/** Everything that says which house this is. The rest of the site only reads it. */
export default function Property({ s, set, bad }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const put = (k) => (v) => set((x) => ({ ...x, [k]: v }));
  const field = (f) => <Field key={f.k} f={f} value={s[f.k]} bad={bad === f.k} onChange={put(f.k)} />;
  const three = (k, en, fr, hint) => ({ k, label: tr(en, fr), type: "i18n", hint });
  const coordinate = (k, en, fr) => ({ k, label: tr(en, fr), type: "number", step: "any" });
  const currencies = Intl.supportedValuesOf("currency").map((c) => [c, `${currencyName(c, lang)} (${c})`]).sort((a, b) => a[1].localeCompare(b[1]));
  const zones = Intl.supportedValuesOf("timeZone").map((z) => [z, z.replaceAll("_", " ")]);
  return (
    <>
      <Box title={tr("The house", "La maison")} className="xl:col-span-2">
        <p className="mb-4 max-w-3xl text-sm text-ink/75">{tr("Pages, e-mails, calendars and search results all use these names. In Texts, they are the words between braces: {house}, {place}, {area}…", "Les pages, e-mails, calendriers et résultats de recherche utilisent tous ces noms. Dans Textes, ce sont les mots entre accolades : {house}, {place}, {area}…")}</p>
        <div className="grid gap-4">{[
          three("houseName", "Full name", "Nom complet"), three("shortName", "Short name, used in sentences", "Nom court, dans les phrases"),
          three("place", "Village or neighbourhood", "Village ou quartier"), three("area", "Nearest city", "Ville la plus proche", tr("Also named as the competent court in the terms of sale.", "Aussi citée comme tribunal compétent dans les conditions de vente.")),
          three("address", "Full address", "Adresse complète"), three("airport", "Airport", "Aéroport", tr("French with its article: “l’aéroport…”", "Avec l’article en français : « l’aéroport… »")),
          { ...three("byCar", "How to come by car", "Venir en voiture"), type: "i18nArea" }, three("beachTrip", "Way to the beach", "Trajet jusqu’à la plage", tr("Example: “two minutes by car”", "Exemple : « deux minutes en voiture »")),
        ].map(field)}</div>
      </Box>
      <Box title={tr("Logo", "Logo")} className="xl:col-span-2">
        <div className="grid gap-6 md:grid-cols-3">
          <Picture label={tr("Emblem (menu, 3D board, browser tab)", "Emblème (menu, planche 3D, onglet)")} without={tr("No emblem", "Pas d’emblème")} value={s.logoMark} onChange={put("logoMark")} />
          <Picture label={tr("Name as a picture (menu, footer)", "Nom en image (menu, pied de page)")} without={tr("The short name is written", "Le nom court est écrit")} value={s.logoWord} onChange={put("logoWord")} />
          <Picture dark={false} label={tr("Image of shared links (1200 × 630)", "Image des liens partagés (1200 × 630)")} without={tr("The photo “Sea at dawn” is used", "La photo « Mer à l’aube » est utilisée")} value={s.shareImage} onChange={put("shareImage")} />
        </div>
        <p className="mt-4 text-sm text-ink/75">{tr("Emblem and name appear on dark blue. Use light logos with a transparent background (PNG or WebP).", "L’emblème et le nom s’affichent sur du bleu foncé. Prenez des logos clairs à fond transparent (PNG ou WebP).")}</p>
      </Box>
      <Box title={tr("Money and languages", "Monnaie et langues")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {field({ k: "currency", label: tr("Currency of all prices", "Monnaie de tous les prix"), type: "select", options: currencies, hint: tr("Prices keep their numbers: check them after a change. Cannot change once real bookings exist.", "Les prix gardent leurs chiffres : vérifiez-les après un changement. Ne peut plus changer dès qu’il y a de vraies réservations.") })}
          {s.currency !== "EUR" && field({ k: "euroRate", label: tr(`${s.currency} for one euro`, `${s.currency} pour un euro`), type: "number", step: "0.01", hint: tr("Shown as an indication. 0 = no euros", "Montré à titre indicatif. 0 = pas d’euros") })}
          <Languages value={s.languages} onChange={put("languages")} />
        </div>
      </Box>
      <Box title={tr("Position and time", "Position et heure")}>
        <div className="grid gap-4 sm:grid-cols-2">{[
          { ...coordinate("latitude", "Latitude of the house", "Latitude de la maison"), hint: tr("Empty: the map looks for the address", "Vide : la carte cherche l’adresse") }, coordinate("longitude", "Longitude of the house", "Longitude de la maison"),
          { ...coordinate("seaLatitude", "Latitude at sea", "Latitude en mer"), hint: tr("A point just offshore, for the waves", "Un point au large, pour les vagues") }, coordinate("seaLongitude", "Longitude at sea", "Longitude en mer"),
          { k: "timeZone", label: tr("Time zone", "Fuseau horaire"), type: "select", options: zones }, { k: "country", label: tr("Country code", "Code du pays"), hint: "MA, ES, PT…" },
          { k: "bookingLetters", label: tr("Letters before booking numbers", "Lettres avant les numéros de réservation"), hint: `${s.bookingLetters || "…"}-7KD42P` },
        ].map(field)}</div>
      </Box>
    </>
  );
}
