import { useState } from "react";
import { addDays, eachNight } from "../../shared/stay.js";
import { LateCalendar } from "./errors.jsx";
import { Box, Btn, call, Head, money, nameOf, shortDate, useAdmin, useCan, useLoad, useTr } from "./kit.jsx";

const CHECKS = {
  rooms: ["Replace the example rooms with yours (Rooms)", "Remplacer les chambres d’exemple par les vôtres (Chambres)"],
  activities: ["Replace the example activities and prices (Activities)", "Remplacer les activités et prix d’exemple (Activités)"],
  email: ["Give the house e-mail address (Settings)", "Indiquer l’e-mail de la maison (Réglages)"],
  company: ["Fill in company name, address and ICE (Settings)", "Remplir société, adresse et ICE (Réglages)"],
  smtp: ["Connect a mail account (SMTP in the .env file)", "Relier un compte e-mail (SMTP dans le fichier .env)"],
  siteUrl: ["Set the public address (SITE_URL in the .env file)", "Indiquer l’adresse publique (SITE_URL dans le fichier .env)"],
  whatsapp: ["WhatsApp number (Settings)", "Numéro WhatsApp (Réglages)"],
  secondPlace: ["A second place for the backups, on another disk", "Un deuxième endroit pour les sauvegardes, sur un autre disque"],
  photos: ["Real photos of the house (Photos)", "Vraies photos de la maison (Photos)"], waves: ["Paid key for the wave forecast", "Clé payante pour la prévision des vagues"],
};

/** Bars for one measure over days, with the exact values on hover and for screen readers. */
function Bars({ data, format, label, max }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  const { lang } = useAdmin();
  const [at, setAt] = useState(null);
  const shown = at === null ? null : data[at];
  return (
    <figure className="relative">
      <div className="flex h-32 items-end gap-[2px] border-b border-ink/30" onPointerLeave={() => setAt(null)}>
        {data.map((d, i) => <div key={d.date} onPointerEnter={() => setAt(i)} className="flex h-full flex-1 items-end"><div className={`w-full rounded-t ${at === i ? "bg-ink" : "bg-glass"}`} style={{ height: `${Math.max(d.value ? 3 : 0, (d.value / top) * 100)}%` }} /></div>)}
      </div>
      <figcaption className="mt-2 flex justify-between gap-3 text-xs"><span>{data[0] && shortDate(data[0].date, lang)}</span><strong aria-live="off">{shown ? `${shortDate(shown.date, lang)}: ${format(shown.value)}` : label}</strong><span>{data[0] && shortDate(data.at(-1).date, lang)}</span></figcaption>
      <div className="sr-only"><table><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.date}><th scope="row">{d.date}</th><td>{format(d.value)}</td></tr>)}</tbody></table></div>
    </figure>
  );
}

const MAIL_PROBLEM = {
  password: ["The mail server refuses the sign-in name or password (SMTP in the .env file).", "Le serveur d’e-mail refuse l’identifiant ou le mot de passe (SMTP dans le fichier .env)."],
  unreachable: ["The mail server does not answer.", "Le serveur d’e-mail ne répond pas."],
};
/** E-mails that did not leave. The guest has not been told: the team can still call them. */
function MailTrouble({ mail, reload }) {
  const tr = useTr();
  const { open, say } = useAdmin();
  if (!mail.problem && !mail.late && !mail.failed.length) return null;
  const act = (m, action, text) => call(`/outbox/${m.id}/${action}`, "POST", {}).then(() => { reload(); say(text, true); }, say);
  return (
    <Box className="mb-5 border-2 border-clay" title={tr("E-mails", "E-mails")}>
      {(mail.problem || mail.late) && <p>{mail.problem && tr(...MAIL_PROBLEM[mail.problem])} {mail.waiting > 0 && tr(`${mail.waiting} e-mail(s) are waiting. The site keeps trying for two days.`, `${mail.waiting} e-mail(s) en attente. Le site réessaie pendant deux jours.`)}</p>}
      {mail.failed.length > 0 && (
        <>
          <p className="mt-1 font-semibold">{tr("These were never sent. Tell the guest yourself, or try again:", "Ceux-ci ne sont jamais partis. Prévenez le client vous-même, ou réessayez :")}</p>
          <ul className="mt-2 divide-y divide-ink/10">{mail.failed.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
              <span className="min-w-64 flex-1"><strong>{m.subject}</strong>{m.name && <span className="block">{m.name}{m.phone && <>, <a className="underline" href={`https://wa.me/${m.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{m.phone}</a></>}</span>}</span>
              {m.booking_id && <Btn tone="plain" onClick={() => open("bookings", m.booking_id)}>{tr("Open the booking", "Ouvrir la réservation")}</Btn>}
              <Btn tone="plain" onClick={() => act(m, "again", tr("It will be sent again", "Nouvel essai en cours"))}>{tr("Try again", "Réessayer")}</Btn>
              <Btn tone="plain" onClick={() => act(m, "aside", tr("Done", "C’est fait"))}>{tr("Dealt with", "C’est réglé")}</Btn>
            </li>
          ))}</ul>
        </>
      )}
    </Box>
  );
}

/** What needs a look before anything else. Shown only when there is a problem. */
function Problems({ o }) {
  const tr = useTr();
  const { lang } = useAdmin();
  if (!o.oversold.length && !o.outside.length && !o.calendars.length) return null;
  return (
    <Box className="mb-5 border-2 border-clay" title={tr("Check these dates", "Vérifiez ces dates")}>
      <ul className="space-y-1.5">
        {o.calendars.map((f) => <li key={"f" + f.id}><strong>{f.channel}, {nameOf(f.room, lang)}</strong>: <LateCalendar feed={f} /></li>)}
        {o.oversold.map((x, i) => <li key={"o" + i}><strong>{nameOf(x.room, lang)}</strong>: {tr(`more places taken than exist on ${x.nights} night(s), from ${shortDate(x.first, lang)}. Move a booking or call the platform.`, `plus de places prises que disponibles sur ${x.nights} nuit(s), dès le ${shortDate(x.first, lang)}. Déplacez une réservation ou appelez la plateforme.`)}</li>)}
        {o.outside.map((x) => <li key={x.id}><strong>{nameOf(x.room, lang)}</strong>: {tr(`${x.reason} shows a stay from ${shortDate(x.start, lang)} to ${shortDate(x.end, lang)} that no booking here explains. Look it up on ${x.reason}. The nights stay closed.`, `${x.reason} indique un séjour du ${shortDate(x.start, lang)} au ${shortDate(x.end, lang)} qu’aucune réservation ici n’explique. Vérifiez-le sur ${x.reason}. Ces nuits restent fermées.`)}</li>)}
      </ul>
    </Box>
  );
}

const BACKUP_PROBLEM = {
  late: ["No backup for more than a day. Check that the site keeps running.", "Aucune sauvegarde depuis plus d’un jour. Vérifiez que le site tourne sans arrêt."],
  failed: ["The last backup failed. The site tries again every hour.", "La dernière sauvegarde a échoué. Le site réessaie toutes les heures."],
  full: ["The disk is full: no backup can be made.", "Le disque est plein : aucune sauvegarde n’est possible."],
  missing: ["The disk or folder of the second copy is not there.", "Le disque ou le dossier de la deuxième copie est introuvable."],
  copy: ["The second copy failed. The site tries again every hour.", "La deuxième copie a échoué. Le site réessaie toutes les heures."],
  low: ["Less than 500 MB left on the server’s disk.", "Moins de 500 Mo libres sur le disque du serveur."],
};
/** For the owner: a backup that silently stopped is the one that is missing on the day it is needed. */
function BackupTrouble({ backup: b }) {
  const tr = useTr();
  const wrong = b ? [b.problem, b.copyProblem === "failed" ? "copy" : b.copyProblem, b.diskLow && "low"].filter(Boolean) : [];
  if (!wrong.length) return null;
  return (
    <Box className="mb-5 border-2 border-clay" title={tr("Backups", "Sauvegardes")}>
      <ul className="space-y-1.5">{wrong.map((k) => <li key={k}>{tr(...BACKUP_PROBLEM[k])}</li>)}</ul>
      <p className="mt-2 text-sm text-ink/75">{tr("Show this message to the person who looks after the server.", "Montrez ce message à la personne qui s’occupe du serveur.")}</p>
    </Box>
  );
}

/** The site starts in test mode. This is the way out of it. */
function TestMode({ o, setMode }) {
  const tr = useTr();
  const can = useCan();
  if (o.mode === "live") return null;
  if (!can("settings")) return <p className="mb-5 rounded bg-sun px-5 py-3 font-semibold">{tr("Test mode: these bookings are not real yet.", "Mode test : ces réservations ne sont pas encore réelles.")}</p>;
  const ready = o.checklist.every((c) => c.ok || !c.required);
  const left = o.checklist.filter((c) => !c.ok && c.required).length;
  return (
    <details className="mb-5 rounded border-2 border-ember bg-white p-5">
      <summary className="cursor-pointer font-bold">{tr("Test mode.", "Mode test.")} {ready ? tr("Everything required is ready.", "Tout ce qui est obligatoire est prêt.") : tr(`${left} thing(s) to finish before opening to real guests`, `${left} point(s) à terminer avant d’ouvrir aux vrais clients`)}</summary>
      <ul className="mt-4 grid gap-x-8 gap-y-1.5 md:grid-cols-2">{o.checklist.map((c) => <li key={c.id} className="flex gap-2.5"><span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${c.ok ? "bg-glass text-white" : "border-2 border-ink/40"}`}>{c.ok && "✓"}</span><span>{tr(...CHECKS[c.id])}{!c.required && <span className="text-ink/75"> ({tr("optional", "facultatif")})</span>}<span className="sr-only">: {c.ok ? tr("done", "fait") : tr("to do", "à faire")}</span></span></li>)}</ul>
      {can("owner") && <Btn className="mt-4" disabled={!ready} onClick={() => setMode("live")}>{tr("Open to real bookings", "Ouvrir aux vraies réservations")}</Btn>}
    </details>
  );
}

export default function Today() {
  const tr = useTr();
  const { lang, open, say, ask } = useAdmin();
  const can = useCan();
  const [o, reload] = useLoad("/overview");
  if (!o) return null;
  const setMode = async (mode) => {
    if (mode === "live" && !(await ask({ title: tr("Open the site to real bookings?", "Ouvrir le site aux vraies réservations ?"), text: tr("Test bookings stop counting.", "Les réservations de test ne compteront plus."), yes: tr("Open", "Ouvrir") }))) return;
    call("/mode", "PUT", { mode }).then(() => { reload(); say(tr("Done", "C’est fait"), true); }, say);
  };
  const row = (b, right) => <li key={b.id}><button type="button" onClick={() => open("bookings", b.id)} className="flex w-full items-center justify-between gap-4 py-2.5 text-start hover:underline"><span><strong>{b.name}</strong>{b.guests && <span className="text-ink/75">, {b.guests} pers.</span>}</span><span className="shrink-0">{right}</span></button></li>;
  const list = (title, rows, right, count = rows.length) => <Box title={<>{title}{count > 0 && <span className="ms-2 rounded bg-sun px-2 py-0.5 text-sm">{count}</span>}</>}>{rows.length ? <ul className="divide-y divide-ink/10">{rows.map((b) => row(b, right(b)))}</ul> : <p className="text-ink/75">{tr("None", "Aucun")}</p>}</Box>;
  const due = (b) => (b.balance ? `${tr("due", "reste")} ${money(b.balance)}` : tr("paid", "payé"));
  const free = o.tonight.reduce((n, r) => n + r.free, 0), places = o.tonight.reduce((n, r) => n + r.units, 0);
  const figures = [
    [o.inHouse, tr("guests in the house", "clients sur place"), "planning"], [o.arriving.length, tr("arrivals to record", "arrivées à enregistrer"), "planning"], [o.leaving.length, tr("departures to record", "départs à enregistrer"), "planning"],
    [`${free}/${places}`, tr("beds and rooms free tonight", "lits et chambres libres ce soir"), "planning"], [o.toClean, tr("beds and rooms to clean", "lits et chambres à nettoyer"), "board"], [o.confirmed, tr("confirmed stays to come", "séjours confirmés à venir"), "bookings"],
  ];
  const byDay = Object.fromEntries(o.visits.map((v) => [v.day, v.count]));
  const views = o.visits.reduce((n, v) => n + v.count, 0);
  const month = new Date(o.today + "T00:00:00Z").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <>
      <Head title={<>{tr("Today", "Aujourd’hui")} <span className="font-normal text-ink/75">{shortDate(o.today, lang)}</span></>}><Btn tone="plain" onClick={() => open("planning")}>{tr("Calendar", "Calendrier")}</Btn><Btn onClick={() => open("bookings", "new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      <MailTrouble mail={o.mail} reload={reload} />
      <BackupTrouble backup={o.backup} />
      <Problems o={o} />
      <TestMode o={o} setMode={setMode} />
      <ul className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded bg-foam/25 sm:grid-cols-3 xl:grid-cols-6">{figures.map(([n, label, tab]) => (
        <li key={label}><button type="button" onClick={() => open(tab)} className="flex h-full w-full flex-col bg-petrol px-5 py-4 text-start text-white transition-colors hover:bg-ink"><strong className="block text-3xl">{n}</strong><span className="text-sm">{label}</span></button></li>
      ))}</ul>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {list(tr("To confirm", "À confirmer"), o.requests, (b) => shortDate(b.arrival, lang))}
        {list(tr("To check in", "Arrivées à enregistrer"), o.arriving, (b) => `${b.arrival < o.today ? `${tr("since", "depuis le")} ${shortDate(b.arrival, lang)}, ` : ""}${due(b)}`)}
        {list(tr("To check out", "Départs à enregistrer"), o.leaving, (b) => (b.balance ? <strong className="text-clay">{due(b)}</strong> : due(b)))}
        {list(tr("Next arrivals", "Prochaines arrivées"), o.upcoming, (b) => shortDate(b.arrival, lang), 0)}
        <Box title={tr("Still to be paid", "Reste à encaisser")}>
          <p className="text-3xl font-bold">{money(o.owed.amount)}</p>
          <p className="mb-2 mt-1">{tr(`${o.owed.count} booking(s), ${o.owed.unpaid} with nothing received yet`, `${o.owed.count} réservation(s), dont ${o.owed.unpaid} sans aucun paiement`)}</p>
          {o.owing.length > 0 && <ul className="divide-y divide-ink/10 border-t border-ink/10">{o.owing.map((b) => row(b, b.status === "CHECKED_OUT" ? <strong className="text-clay">{money(b.balance)}, {tr("left", "parti")}</strong> : money(b.balance)))}</ul>}
          {o.owed.count > o.owing.length && <button type="button" className="mt-3 text-sm underline" onClick={() => open("bookings", "owing")}>{tr("See all", "Tout voir")}</button>}
        </Box>
        <div className="flex flex-col gap-5 md:col-span-2 md:flex-row xl:col-span-1 xl:flex-col [&>*]:flex-1 xl:[&>*]:flex-none">
        {o.refunds.length > 0 && list(tr("Refunds to make", "Remboursements à faire"), o.refunds, (b) => money(b.refund_due))}
        {o.month && (
          <Box title={month}>
            <dl className="space-y-4">
              <div><dt>{tr("Money received", "Argent reçu")}</dt><dd className="text-2xl font-bold">{money(o.month.received)}</dd>{o.month.refunded > 0 && <dd className="text-sm">{tr("given back:", "rendu :")} {money(o.month.refunded)}</dd>}</div>
              <div><dt>{tr("Value of the stays arriving this month", "Valeur des séjours qui arrivent ce mois-ci")}</dt><dd className="text-2xl font-bold">{money(o.month.value)}</dd><dd className="text-sm">{tr(`${o.month.stays} stay(s), ${o.month.guests} guest(s)`, `${o.month.stays} séjour(s), ${o.month.guests} client(s)`)}</dd></div>
            </dl>
            <button type="button" className="mt-3 text-sm underline" onClick={() => open("reports")}>{tr("All reports", "Tous les rapports")}</button>
          </Box>
        )}
        <Box title={tr("Free tonight", "Libre ce soir")}><ul className="divide-y divide-ink/10">{o.tonight.map((r) => <li key={r.id} className="flex justify-between gap-4 py-2"><span>{nameOf(r.name, lang)}</span><strong>{r.free} / {r.units} {r.kind === "shared" ? tr("beds", "lits") : tr("rooms", "chambres")}</strong></li>)}</ul></Box>
        <Box title="Messages"><p>{o.unread ? <button type="button" className="font-semibold underline" onClick={() => open("messages")}>{o.unread} {tr("unread", "non lus")}</button> : tr("No unread message", "Aucun message non lu")}</p>
          {!o.mail.configured && <p className="mt-2 text-sm font-semibold text-clay">{tr("E-mails are not being sent: no mail account yet.", "Les e-mails ne partent pas : aucun compte relié.")}</p>}</Box>
        </div>
        <Box title={tr("Beds and rooms taken, next 30 nights", "Lits et chambres occupés, 30 prochaines nuits")} className="md:col-span-2 xl:col-span-3"><Bars data={o.occupancy.map((d) => ({ date: d.date, value: Math.round(d.share * 100) }))} max={100} format={(v) => v + " %"} label={tr("Share of beds and rooms", "Part des lits et chambres")} /></Box>
        <Box title={tr("Most viewed pages, 30 days", "Pages les plus vues, 30 jours")}><ul>{o.pages.map((p) => <li key={p.page} className="flex justify-between py-0.5"><span>{p.page}</span><strong>{p.count}</strong></li>)}</ul><p className="mt-3 text-sm">{o.languages.map((l) => `${l.lang.toUpperCase()} ${l.count}`).join(", ")}</p></Box>
        <Box title={`${tr("Page views, 30 days:", "Pages vues, 30 jours :")} ${views}`} className="md:col-span-2"><Bars data={eachNight(addDays(o.today, -29), addDays(o.today, 1)).map((d) => ({ date: d, value: byDay[d] || 0 }))} format={String} label={tr("Views per day", "Vues par jour")} /></Box>
      </div>
      {o.mode === "live" && can("owner") && <p className="mt-8 text-sm"><button type="button" className="underline" onClick={() => setMode("test")}>{tr("Go back to test mode", "Revenir en mode test")}</button></p>}
    </>
  );
}
