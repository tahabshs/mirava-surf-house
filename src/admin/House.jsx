import { useMemo, useState } from "react";
import { content } from "../i18n/content.js";
import { pages } from "../i18n/pages.js";
import { FACILITIES, facilityName } from "../../shared/facilities.js";
import { CATEGORIES, MOMENTS } from "../../shared/stay.js";
import { LANGS } from "../../shared/langs.js";
import { PAGES } from "../../shared/pages.js";
import { refreshProperty } from "../lib/site.js";
import { calendarProblem } from "./errors.jsx";
import Property from "./Property.jsx";
import { Box, Btn, call, dateTime, DownloadLink, Field, Head, inputClass, currency, money, nameOf, PhotoButton, shortDate, Table, useAdmin, useCan, useLoad, useTr } from "./kit.jsx";

const Tag = ({ children, tone = "bg-sun" }) => <span className={`rounded px-2 py-0.5 text-xs font-bold ${tone}`}>{children}</span>;
const L = { en: "", fr: "", ar: "" };

export function Rooms() {
  const tr = useTr();
  const { lang } = useAdmin();
  const fields = [
    { k: "name", label: tr("Name", "Nom"), type: "i18n" },
    { k: "kind", label: "Type", type: "select", options: [["shared", tr("Shared: sold by the bed", "Partagée : vendue au lit")], ["private", tr("Private: sold by the room", "Privée : vendue à la chambre")]] },
    { k: "units", label: tr("How many beds, or identical private rooms", "Nombre de lits, ou de chambres privées identiques"), type: "number" },
    { k: "capacity", label: tr("People per private room", "Personnes par chambre privée"), type: "number", when: (r) => r.kind === "private" },
    { k: "price", label: tr(`${currency()} per night, tax included (per bed or room)`, `${currency()} par nuit TTC (par lit ou chambre)`), type: "number" },
    { k: "bath", label: tr("Bathroom", "Salle de bain"), type: "select", options: [["shared", tr("Shared", "Partagée")], ["private", tr("Private", "Privée")]] },
    { k: "sort", label: tr("Order", "Ordre"), type: "number" }, { k: "active", label: tr("Open for booking", "Ouverte à la réservation"), type: "bool" }, { k: "text", label: "Description", type: "i18nArea" },
    { k: "facilities", label: tr("What it offers (shown on the site)", "Ce qu’elle offre (affiché sur le site)"), type: "pick", options: Object.keys(FACILITIES).map((k) => [k, facilityName(k, lang)]) },
  ];
  return <Table name="rooms" title={tr("Rooms", "Chambres")} fields={fields} blank={{ kind: "shared", units: 4, capacity: 1, price: "", bath: "shared", name: L, text: L, photos: [], facilities: [], active: 1, sort: 0 }}
    line={(r) => <><strong className="min-w-48">{nameOf(r.name, lang)}</strong><span>{r.kind === "shared" ? `${r.units} ${tr("beds", "lits")}` : `${r.units} × ${r.capacity} pers.`}</span><span>{money(r.price)}</span>{r.example ? <Tag>{tr("Example: open and save with your details", "Exemple : ouvrir et enregistrer avec vos données")}</Tag> : null}{!r.active && <Tag tone="bg-ink/15">{tr("Closed", "Fermée")}</Tag>}</>}
    extra={(room, set) => (
      <div className="mt-5"><p className="mb-2 text-sm font-semibold">{tr("Photos (the first one is the main photo)", "Photos (la première est la principale)")}</p>
        <div className="flex flex-wrap items-center gap-3">{room.photos.map((p) => <figure key={p} className="text-center"><img src={p} alt="" className="h-24 w-32 object-cover" /><button type="button" className="text-sm underline" onClick={() => set((r) => ({ ...r, photos: r.photos.filter((x) => x !== p) }))}>{tr("Remove", "Retirer")}</button></figure>)}
          <PhotoButton onDone={(url) => set((r) => ({ ...r, photos: [...r.photos, url] }))}>{tr("Add photos", "Ajouter des photos")}</PhotoButton></div></div>
    )} />;
}

export function Prices() {
  const tr = useTr();
  const { lang } = useAdmin();
  const [rooms] = useLoad("/rooms");
  if (!rooms) return null;
  return (
    <div className="space-y-12">
      <Table name="seasons" title={tr("Seasons", "Saisons")} intro={tr("Outside a season, the normal room price applies. In a season, the percentage changes every price, unless you give a room its own price.", "Hors saison, le prix normal s’applique. En saison, le pourcentage change tous les prix, sauf si vous donnez un prix propre à une chambre.")}
        fields={[{ k: "name", label: tr("Name", "Nom") }, { k: "start", label: tr("First night", "Première nuit"), type: "date" }, { k: "end", label: tr("Last night", "Dernière nuit"), type: "date" }, { k: "percent", label: tr("Change in % (20 or -10)", "Variation en % (20 ou -10)"), type: "number" }]}
        blank={{ name: "", start: "", end: "", percent: 0, prices: {} }} line={(s) => <><strong className="min-w-48">{s.name}</strong><span>{shortDate(s.start, lang)} – {shortDate(s.end, lang)} {s.end.slice(0, 4)}</span><span>{s.percent > 0 && "+"}{s.percent} %</span></>}
        extra={(s, set) => <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{rooms.map((r) => <Field key={r.id} f={{ k: "p" + r.id, label: `${nameOf(r.name, lang)} (${currency()})`, type: "number" }} value={s.prices?.[r.id]} onChange={(v) => set((x) => ({ ...x, prices: { ...x.prices, [r.id]: v } }))} />)}</div>} />
      <Table name="promos" title={tr("Promo codes", "Codes promo")} blank={{ code: "", percent: 10, start: "", end: "", max_uses: "", min_nights: "", active: 1 }}
        fields={[{ k: "code", label: "Code" }, { k: "percent", label: tr("Discount in %", "Remise en %"), type: "number" }, { k: "start", label: tr("Usable from (optional)", "Utilisable dès le (facultatif)"), type: "date" }, { k: "end", label: tr("Until (optional)", "Jusqu’au (facultatif)"), type: "date" }, { k: "max_uses", label: tr("Maximum uses (optional)", "Utilisations maximum (facultatif)"), type: "number" }, { k: "min_nights", label: tr("Minimum nights (optional)", "Nuits minimum (facultatif)"), type: "number" }, { k: "active", label: tr("Active", "Actif"), type: "bool" }]}
        line={(p) => <><strong className="min-w-48 font-mono">{p.code}</strong><span>-{p.percent} %</span>{!p.active && <Tag tone="bg-ink/15">{tr("Off", "Inactif")}</Tag>}</>} />
    </div>
  );
}

export function Activities() {
  const tr = useTr();
  const { lang } = useAdmin();
  const kinds = { surf: "Surf", experiences: tr("Experiences", "Expériences"), food: tr("Food", "Restauration"), beauty: tr("Beauty", "Beauté") };
  const moments = { morning: tr("Morning", "Matin"), afternoon: tr("Afternoon", "Après-midi"), evening: tr("Evening", "Soir") };
  return <Table name="activities" title={tr("Activities and extras", "Activités et options")} blank={{ category: "surf", price: "", unit: "person", moment: "morning", name: L, text: L, active: 1, sort: 0 }}
    fields={[{ k: "name", label: tr("Name", "Nom"), type: "i18n" }, { k: "category", label: tr("Page", "Page"), type: "select", options: CATEGORIES.map((c) => [c, kinds[c]]) }, { k: "price", label: tr(`${currency()}, tax included`, `${currency()} TTC`), type: "number" }, { k: "unit", label: tr("Price per", "Prix par"), type: "select", options: [["person", tr("Person", "Personne")], ["item", tr("Item (a board, a treatment)", "Unité (une planche, un soin)")]] }, { k: "moment", label: tr("Time of day", "Moment"), type: "select", options: MOMENTS.map((m) => [m, moments[m]]) }, { k: "sort", label: tr("Order", "Ordre"), type: "number" }, { k: "active", label: tr("On sale", "En vente"), type: "bool" }, { k: "text", label: "Description", type: "i18nArea" }]}
    line={(a) => <><strong className="min-w-48">{nameOf(a.name, lang)}</strong><span className="min-w-28">{kinds[a.category]}</span><span>{money(a.price)}</span>{a.example ? <Tag>{tr("Example", "Exemple")}</Tag> : null}{!a.active && <Tag tone="bg-ink/15">{tr("Off", "Retirée")}</Tag>}</>} />;
}

export function Events() {
  const tr = useTr();
  const { lang } = useAdmin();
  return <Table name="events" title={tr("Rooftop events", "Soirées rooftop")} intro={tr("Past events leave the site by themselves.", "Les soirées passées disparaissent seules du site.")} blank={{ date: "", time: "", title: L, text: L }}
    fields={[{ k: "date", label: "Date", type: "date" }, { k: "time", label: tr("Time", "Heure") }, { k: "title", label: tr("Title", "Titre"), type: "i18n" }, { k: "text", label: tr("Musicians, theme", "Musiciens, thème"), type: "i18nArea" }]} line={(e) => <><strong className="min-w-32">{shortDate(e.date, lang)} {e.time}</strong><span>{nameOf(e.title, lang)}</span></>} />;
}

/* ---------- texts ---------- */

const flat = (node, path = "") => (typeof node === "string" ? [[path, node]] : Object.entries(node).flatMap(([k, v]) => flat(v, path ? `${path}.${k}` : k)));
const SECTIONS = {
  nav: ["Menu", "Menu"], pages: ["Page names", "Noms des pages"], hero: ["Home: opening", "Accueil : ouverture"], phil: ["Home: philosophy", "Accueil : philosophie"], surf: ["Home: surf", "Accueil : surf"], boards: ["Home: boards", "Accueil : planches"], stay: ["Home: stay", "Accueil : séjour"], exp: ["Home: experiences", "Accueil : expériences"], life: ["Home: food, rooftop, beauty", "Accueil : table, rooftop, beauté"], gal: ["Home: gallery", "Accueil : galerie"], loc: ["Home: location", "Accueil : lieu"], contact: ["Home: contact", "Accueil : contact"], report: ["Surf report", "Bulletin de surf"], foot: ["Footer", "Pied de page"],
  "inner.common": ["Shared words", "Mots communs"], "inner.rooms": ["Rooms page", "Page chambres"], "inner.surf": ["Surf page", "Page surf"], "inner.experiences": ["Experiences page", "Page expériences"], "inner.food": ["Food page", "Page restauration"], "inner.beauty": ["Beauty page", "Page beauté"], "inner.rooftop": ["Rooftop page", "Page rooftop"], "inner.farm": ["Farm page", "Page ferme"], "inner.groups": ["Groups page", "Page groupes"], "inner.info": ["Practical info", "Infos pratiques"], "inner.legal": ["Legal pages", "Pages légales"], "inner.book": ["Booking", "Réservation"], "inner.booking": ["Guest’s booking page", "Page du client"], seo: ["Search engines: titles and descriptions", "Moteurs de recherche : titres et descriptions"],
};
const ALL = Object.fromEntries(LANGS.map((l) => [l, Object.fromEntries([...flat(content[l]), ...flat(pages[l], "inner"), ...Object.entries(PAGES).flatMap(([page, texts]) => flat(texts[l], `seo.${page || "home"}`))])]));

export function Texts() {
  const tr = useTr();
  const { say } = useAdmin();
  const [s] = useLoad("/settings");
  const [edits, setEdits] = useState(null);
  const [section, setSection] = useState("hero");
  const [q, setQ] = useState("");
  const now = edits || s?.texts || {};
  const keys = useMemo(() => {
    const word = q.trim().toLowerCase();
    return Object.keys(ALL.en).filter((k) => (word ? ["en", "fr", "ar"].some((l) => (now[l]?.[k] || ALL[l][k] || "").toLowerCase().includes(word)) : k.startsWith(section + "."))).slice(0, 150);
  }, [section, q, now]);
  if (!s) return null;
  const write = (l, k, v) => setEdits(() => { const mine = { ...now[l] }; if (!v.trim() || v === ALL[l][k]) delete mine[k]; else mine[k] = v; return { ...now, [l]: mine }; });
  const save = () => call("/settings", "PUT", { texts: now }).then(() => say(tr("Texts are online", "Les textes sont en ligne"), true), say);
  return (
    <>
      <Head title={tr("Texts", "Textes")}><Btn onClick={save} disabled={!edits}>{tr("Save", "Enregistrer")}</Btn></Head>
      <p className="-mt-3 mb-5 max-w-3xl">{tr("Change any sentence of the site. Empty a field to get the original back. Keep the words in {braces}: the site fills them in, for example {house} with the name from Settings.", "Modifiez chaque phrase du site. Videz un champ pour retrouver l’original. Gardez les mots entre {accolades} : le site les remplit, par exemple {house} avec le nom écrit dans Réglages.")}</p>
      <div className="mb-5 flex flex-wrap gap-2"><select aria-label={tr("Section", "Section")} value={section} onChange={(e) => { setSection(e.target.value); setQ(""); }} className={inputClass + " !w-64"}>{Object.entries(SECTIONS).map(([k, n]) => <option key={k} value={k}>{tr(...n)}</option>)}</select><input type="search" placeholder={tr("Or search a sentence", "Ou chercher une phrase")} aria-label={tr("Search", "Rechercher")} value={q} onChange={(e) => setQ(e.target.value)} className={inputClass + " !w-72"} /></div>
      <ul className="space-y-2">{keys.map((k) => <li key={k} className="grid gap-2 rounded bg-white p-3 md:grid-cols-3">{["fr", "en", "ar"].map((l) => { const v = now[l]?.[k] ?? ALL[l][k] ?? ""; return <textarea key={k + l} aria-label={`${k} ${l}`} dir={l === "ar" ? "rtl" : "ltr"} rows={Math.max(1, Math.ceil(v.length / 42))} defaultValue={v} onBlur={(e) => e.target.value !== v && write(l, k, e.target.value)} onChange={() => edits || setEdits(now)} className={`${inputClass} resize-y ${now[l]?.[k] ? "!border-glass" : ""}`} />; })}</li>)}</ul>
    </>
  );
}

/* ---------- photos ---------- */

const SLOTS = [["q", "Empty wave (home, surf page)", "Vague vide (accueil, page surf)"], ["d", "Ridden wave (home, gallery)", "Vague surfée (accueil, galerie)"], ["poster", "Sea at dawn (fishing, gallery)", "Mer à l’aube (pêche, galerie)"], ["s1", "Yoga, groups", "Yoga, groupes"], ["s2", "Private room", "Chambre privée"], ["s3", "Horse riding, honeymoons", "Équitation, lune de miel"], ["s4", "Gallery: board on the beach", "Galerie : planche sur la plage"], ["s6", "Rooftop, shared room", "Rooftop, chambre partagée"]];
export function Photos() {
  const tr = useTr();
  const { say } = useAdmin();
  const [s, reload] = useLoad("/settings");
  if (!s) return null;
  const mine = s.photos || {};
  const save = (next) => call("/settings", "PUT", { photos: next }).then(() => { say(tr("Photo is online", "La photo est en ligne"), true); return reload(); }, say);
  return (
    <>
      <Head title="Photos" /><p className="-mt-3 mb-5 max-w-3xl">{tr("Replace the atmosphere images with real photos. The “atmosphere image” label disappears by itself. Room photos are added in Rooms.", "Remplacez les images d’ambiance par de vraies photos. La mention « image d’ambiance » disparaît seule. Les photos des chambres s’ajoutent dans Chambres.")}</p>
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{SLOTS.map(([k, en, fr]) => <li key={k} className="rounded bg-white p-3"><img src={mine[k] || `/assets/${k}.jpg`} alt="" className="aspect-[4/3] w-full object-cover" /><p className="my-3 font-semibold">{tr(en, fr)}</p><PhotoButton onDone={(url) => save({ ...mine, [k]: url })}>{tr("Replace", "Remplacer")}</PhotoButton>{mine[k] && <button type="button" className="ms-3 text-sm underline" onClick={() => { const { [k]: _, ...rest } = mine; save(rest); }}>{tr("Original", "Original")}</button>}</li>)}</ul>
    </>
  );
}

/* ---------- other platforms ---------- */

export function Sync() {
  const tr = useTr();
  const { lang, say } = useAdmin();
  const [rooms] = useLoad("/rooms");
  const [overlaps, again] = useLoad("/overlaps");
  const [version, setVersion] = useState(0);
  if (!rooms || !overlaps) return null;
  const room = (id) => nameOf(rooms.find((r) => r.id === id)?.name, lang);
  const link = (f) => `${window.location.origin}/calendar/${f.token}.ics`;
  return (
    <>
      <Table key={version} name="feeds" title={tr("Shared calendars", "Calendriers partagés")} intro={tr("These links share closed dates, and nothing else: no guest names, no prices, no payments, no messages. Add one line per listing. Paste the calendar link (iCal) that Airbnb or Booking.com gives you, then copy our link into their site. We read theirs every 15 minutes; they read ours when they decide, often after several hours. A double booking therefore stays possible. This is not a channel manager.", "Ces liens partagent des dates fermées, et rien d’autre : ni noms, ni prix, ni paiements, ni messages. Ajoutez une ligne par annonce. Collez le lien de calendrier (iCal) donné par Airbnb ou Booking.com, puis copiez notre lien chez eux. Nous lisons les leurs toutes les 15 minutes ; ils lisent le nôtre quand ils le décident, souvent après plusieurs heures. Une double réservation reste donc possible. Ce n’est pas un channel manager.")}
        fields={[{ k: "channel", label: tr("Platform", "Plateforme") }, { k: "room_id", label: tr("Room", "Chambre"), type: "select", options: rooms.map((r) => [r.id, nameOf(r.name, lang)]) }, { k: "units", label: tr("Beds or rooms taken by one booking", "Lits ou chambres pris par réservation"), type: "number" }, { k: "url", label: tr("Their calendar link (https)", "Leur lien de calendrier (https)"), wide: true }]}
        blank={{ channel: "Airbnb", room_id: rooms[0]?.id, units: 1, url: "" }}
        extra={(f) => f.token && <div className="mt-4"><p className="text-sm font-semibold">{tr("Our link, to paste on their site", "Notre lien, à coller chez eux")}</p><input readOnly value={link(f)} onFocus={(e) => e.target.select()} className={inputClass} /></div>}
        line={(f) => <><strong className="min-w-32">{f.channel}</strong><span className="min-w-40">{room(f.room_id)}</span><span className={f.last_error ? "font-semibold text-clay" : ""}>{!f.url ? tr("our link only", "notre lien seulement") : <>{f.last_error && `${calendarProblem(f.last_error, tr)}. `}{f.last_sync ? tr(`Last read ${dateTime(f.last_sync, lang)}`, `Dernière lecture ${dateTime(f.last_sync, lang)}`) : tr("Not read yet", "Pas encore lu")}</>}</span></>} />
      <Btn tone="plain" className="mt-4" onClick={() => call("/sync", "POST", {}).then(() => { setVersion((v) => v + 1); again(); say(tr("Calendars read", "Calendriers lus"), true); }, say)}>{tr("Read them now", "Les lire maintenant")}</Btn>
      {overlaps.length > 0 && <Box className="mt-8" title={tr("Dates that were already full here", "Dates déjà complètes chez nous")}><p className="mb-3 text-ink/85">{tr("Usually our own booking coming back from the platform. If you do not recognise one, it may be a double booking.", "Le plus souvent, notre propre réservation renvoyée par la plateforme. Si l’une vous est inconnue, c’est peut-être une double réservation.")}</p><ul>{overlaps.map((b) => <li key={b.id}>{b.reason}, {room(b.room_id)}: {b.start} – {b.end}</li>)}</ul></Box>}
    </>
  );
}

/* ---------- settings ---------- */

/** One file with everything: bookings, settings, photos. Only the owner may take it. */
function Backups() {
  const tr = useTr();
  const { lang } = useAdmin();
  const [b] = useLoad("/backup");
  if (!b) return null;
  const size = Math.max(0.1, b.size / 2 ** 20).toFixed(1);
  return (
    <Box title={tr("Backups", "Sauvegardes")} className="xl:col-span-2">
      <p>{b.made ? tr(`Last one: ${dateTime(b.made, lang)}, with ${b.photos} photo(s), ${size} MB.`, `Dernière : ${dateTime(b.made, lang)}, avec ${b.photos} photo(s), ${size.replace(".", ",")} Mo.`) : tr("None yet.", "Aucune pour le moment.")} {b.copyProblem ? <strong className="text-clay">{tr("The copy to the second place did not work.", "La copie vers le deuxième endroit n’a pas marché.")}</strong> : b.secondPlace ? tr("Also copied to a second place.", "Copiée aussi à un deuxième endroit.") : tr("It is only on the server’s own disk.", "Elle n’est que sur le disque du serveur.")}</p>
      <p className="mb-4 mt-1 text-sm text-ink/75">{tr("One is made every day. Take one home now and then, and keep it locked away: it holds your guests’ details.", "Il s’en fait une par jour. Emportez-en une de temps en temps et gardez-la sous clé : elle contient les coordonnées de vos clients.")}</p>
      <DownloadLink href="backup.tar.gz">{tr("Download a fresh backup", "Télécharger une sauvegarde à jour")}</DownloadLink>
    </Box>
  );
}

export function Settings() {
  const tr = useTr();
  const { say } = useAdmin();
  const [s, , set] = useLoad("/settings");
  const [bad, setBad] = useState("");
  const can = useCan();
  const [methods, setMethods] = useState(null); // as typed, so a comma can be entered
  if (!s) return null;
  const field = (f) => <Field key={f.k} f={f} value={s[f.k]} bad={bad === f.k} onChange={(v) => set((x) => ({ ...x, [f.k]: v }))} />;
  const group = (title, fields) => <Box title={title}><div className="grid gap-4 sm:grid-cols-2">{fields.map(field)}</div></Box>;
  const tier = (i, k) => (e) => set((x) => ({ ...x, policy: x.policy.map((p, j) => (j === i ? { ...p, [k]: Number(e.target.value) } : p)) }));
  const save = () => { const { texts, photos, ...rest } = s; call("/settings", "PUT", rest).then(() => { setBad(""); refreshProperty(rest); say(tr("Saved", "Enregistré"), true); }, (e) => { setBad(e.data?.field || ""); say(e); }); };
  const company = { name: tr("Company name", "Nom de la société"), form: tr("Legal form", "Forme juridique"), address: tr("Address", "Adresse"), rc: "RC", ice: "ICE", licence: tr("Tourist licence", "Autorisation touristique"), director: tr("Publication director", "Directeur de la publication"), host: tr("Website host", "Hébergeur"), cndp: tr("CNDP number", "Numéro CNDP") };
  return (
    <>
      <Head title={tr("Settings", "Réglages")}><Btn onClick={save}>{tr("Save", "Enregistrer")}</Btn></Head>
      <div className="grid gap-5 xl:grid-cols-2">
        <Property s={s} set={set} bad={bad} />
        {group("Contact", [{ k: "email", label: tr("House e-mail (receives everything)", "E-mail de la maison (reçoit tout)") }, { k: "whatsapp", label: "WhatsApp", hint: tr("With country code: 2126…", "Avec l’indicatif : 2126…") }, { k: "phone", label: tr("Phone shown on the site", "Téléphone affiché") }, { k: "instagram", label: "Instagram", hint: "https://instagram.com/…" }, { k: "facebook", label: "Facebook", hint: "https://facebook.com/…" }, { k: "tiktok", label: "TikTok", hint: "https://tiktok.com/@…" }])}
        {group(tr("Hours", "Horaires"), [{ k: "checkIn", label: tr("Check-in", "Arrivée") }, { k: "checkOut", label: tr("Check-out", "Départ") }, { k: "restaurantHours", label: "Restaurant" }, { k: "buffetHours", label: tr("Rooftop buffet", "Buffet rooftop") }])}
        {group(tr("Booking rules", "Règles de réservation"), [{ k: "minNights", label: tr("Minimum nights", "Nuits minimum"), type: "number" }, { k: "minNightsMoroccan", label: tr("Minimum nights, Moroccan guests", "Nuits minimum, clients marocains"), type: "number" }, { k: "depositPercent", label: tr("Deposit to ask for, in %", "Acompte à demander, en %"), type: "number", hint: tr("0 = no deposit", "0 = pas d’acompte") }, { k: "requestHours", label: tr("Hours a request is held", "Heures de garde d’une demande"), type: "number" }, { k: "reminderDays", label: tr("Days before arrival when guests get a reminder", "Rappel par e-mail, en jours avant l’arrivée"), type: "number", hint: tr("0 = no reminder", "0 = pas de rappel") }, { k: "onlineCheckin", label: tr("Guests may send identity details online before they arrive", "Les clients peuvent envoyer leurs informations d’identité en ligne avant l’arrivée"), type: "bool", hint: tr("Open this only once the CNDP has authorised it.", "À n’ouvrir qu’une fois l’autorisation de la CNDP reçue.") }, { k: "idRetentionDays", label: tr("Days identity details are kept after a stay", "Jours de conservation des pièces après le séjour"), type: "number", hint: tr("They do not replace the signed guest forms, which must be kept for one year.", "Elles ne remplacent pas les bulletins signés, à garder un an.") }, { k: "guestYears", label: tr("Years a guest’s contact details are kept", "Années de conservation des coordonnées d’un client"), type: "number", hint: tr("Counted from the last stay. 0 = kept until someone erases them.", "Comptées depuis le dernier séjour. 0 = gardées jusqu’à effacement manuel.") }])}
        <Box title={tr("How guests pay", "Comment les clients paient")}>
          <p className="mb-4 text-sm text-ink/75">{tr("The site never takes money. Cash and bank transfer are always available.", "Le site n’encaisse jamais d’argent. Espèces et virement sont toujours disponibles.")}</p>
          <div className="grid gap-4">
            <Field f={{ k: "methods", label: tr("Other methods, separated by commas", "Autres modes, séparés par des virgules"), hint: tr("Example: Card at reception", "Exemple : Carte à la réception") }} bad={bad === "paymentMethods"} value={methods ?? s.paymentMethods.join(", ")} onChange={(v) => { setMethods(v); set((x) => ({ ...x, paymentMethods: v.split(",").map((m) => m.trim()).filter(Boolean) })); }} />
            {field({ k: "paymentInfo", label: tr("How to send the deposit (bank details). Shown only to confirmed guests", "Comment envoyer l’acompte (coordonnées bancaires). Visible seulement des clients confirmés"), type: "i18nArea" })}
          </div>
        </Box>
        <Box title={tr("Refund when a guest cancels", "Remboursement en cas d’annulation")}>
          {s.policy.map((p, i) => <div key={i} className="mb-2 flex flex-wrap items-center gap-2"><input type="number" aria-label={tr("Days", "Jours")} value={p.days} onChange={tier(i, "days")} className={inputClass + " !w-20"} />{tr("days or more before arrival:", "jours ou plus avant l’arrivée :")}<input type="number" aria-label="%" value={p.refund} onChange={tier(i, "refund")} className={inputClass + " !w-20"} />%<button type="button" className="text-sm underline" onClick={() => set((x) => ({ ...x, policy: x.policy.filter((_, j) => j !== i) }))}>{tr("Remove", "Retirer")}</button></div>)}
          <Btn tone="plain" onClick={() => set((x) => ({ ...x, policy: [...x.policy, { days: 30, refund: 100 }] }))}>{tr("Add a step", "Ajouter un palier")}</Btn>
          <p className="mt-3 text-sm text-ink/75">{tr("Shown as is on the cancellation page.", "Affiché tel quel sur la page d’annulation.")}</p>
        </Box>
        <Box title={tr("Company (legal pages)", "Société (pages légales)")} className="xl:col-span-2"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(company).map(([k, label]) => <Field key={k} f={{ k: "c-" + k, label }} value={s.company[k]} onChange={(v) => set((x) => ({ ...x, company: { ...x.company, [k]: v } }))} />)}</div></Box>
        {can("owner") && <Backups />}
      </div>
      <Btn className="mt-6" onClick={save}>{tr("Save", "Enregistrer")}</Btn>
    </>
  );
}
