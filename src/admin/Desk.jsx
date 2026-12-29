import { useMemo, useState } from "react";
import { addDays, eachNight, nightsBetween } from "../../shared/stay.js";
import { Box, Btn, call, Empty, Field, Head, inputClass, mad, nameOf, PaymentStatus, shortDate, Status, STATUSES, statusTone, useAdmin, useCan, useCarefulSave, useLoad, useStatusName, useTr } from "./kit.jsx";
import Stay, { NewBooking } from "./Stay.jsx";

/* ---------- today ---------- */

const CHECKS = {
  rooms: ["Replace the example rooms with yours (Rooms)", "Remplacer les chambres d’exemple par les vôtres (Chambres)"],
  activities: ["Replace the example activities and prices (Activities)", "Remplacer les activités et prix d’exemple (Activités)"],
  email: ["Give the house e-mail address (Settings)", "Indiquer l’e-mail de la maison (Réglages)"],
  company: ["Fill in company name, address and ICE (Settings)", "Remplir société, adresse et ICE (Réglages)"],
  smtp: ["Connect a mail account (SMTP in the .env file)", "Relier un compte e-mail (SMTP dans le fichier .env)"],
  siteUrl: ["Set the public address (SITE_URL in the .env file)", "Indiquer l’adresse publique (SITE_URL dans le fichier .env)"],
  whatsapp: ["WhatsApp number (Settings)", "Numéro WhatsApp (Réglages)"],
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
      <figcaption className="mt-2 flex justify-between text-xs"><span>{data[0] && shortDate(data[0].date, lang)}</span><strong aria-live="off">{shown ? `${shortDate(shown.date, lang)}: ${format(shown.value)}` : label}</strong><span>{data[0] && shortDate(data.at(-1).date, lang)}</span></figcaption>
      <div className="sr-only"><table><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.date}><th scope="row">{d.date}</th><td>{format(d.value)}</td></tr>)}</tbody></table></div>
    </figure>
  );
}

export function Today() {
  const tr = useTr();
  const { lang, open, say, ask } = useAdmin();
  const can = useCan();
  const [o, reload] = useLoad("/overview");
  if (!o) return null;
  const row = (b, right) => <li key={b.id}><button type="button" onClick={() => open("bookings", b.id)} className="flex w-full items-center justify-between gap-4 py-2 text-start hover:underline"><span><strong>{b.name}</strong>{b.guests && <span className="text-ink/75">, {b.guests} pers.</span>}</span><span>{right}</span></button></li>;
  const list = (title, rows, right) => <Box title={title}>{rows.length ? <ul className="divide-y divide-ink/10">{rows.map((b) => row(b, right(b)))}</ul> : <p className="text-ink/75">{tr("None", "Aucun")}</p>}</Box>;
  const live = o.mode === "live";
  const owner = can("owner");
  const ready = o.checklist.every((c) => c.ok || !c.required);
  const setMode = async (mode) => {
    if (mode === "live" && !(await ask({ title: tr("Open the site to real bookings?", "Ouvrir le site aux vraies réservations ?"), text: tr("Test bookings stop counting.", "Les réservations de test ne compteront plus."), yes: tr("Open", "Ouvrir") }))) return;
    call("/mode", "PUT", { mode }).then(() => { reload(); say(tr("Done", "C’est fait"), true); }, say);
  };
  const byDay = Object.fromEntries(o.visits.map((v) => [v.day, v.count]));
  const total = o.visits.reduce((n, v) => n + v.count, 0);
  return (
    <>
      <Head title={tr("Today", "Aujourd’hui")}><Btn tone="plain" onClick={() => open("planning")}>{tr("Calendar", "Calendrier")}</Btn><Btn onClick={() => open("bookings", "new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      {(o.oversold.length > 0 || o.outside.length > 0) && (
        <Box className="mb-5 border-2 border-clay" title={tr("Check these dates", "Vérifiez ces dates")}>
          <ul className="space-y-1.5">
            {o.oversold.map((x, i) => <li key={"o" + i}><strong>{nameOf(x.room, lang)}</strong>: {tr(`more places taken than exist on ${x.nights} night(s), from ${shortDate(x.first, lang)}. Move a booking or call the platform.`, `plus de places prises que disponibles sur ${x.nights} nuit(s), dès le ${shortDate(x.first, lang)}. Déplacez une réservation ou appelez la plateforme.`)}</li>)}
            {o.outside.map((x) => <li key={x.id}><strong>{nameOf(x.room, lang)}</strong>: {tr(`${x.reason} shows a stay from ${shortDate(x.start, lang)} to ${shortDate(x.end, lang)} that no booking here explains. Look it up on ${x.reason}. The nights stay closed.`, `${x.reason} indique un séjour du ${shortDate(x.start, lang)} au ${shortDate(x.end, lang)} qu’aucune réservation ici n’explique. Vérifiez-le sur ${x.reason}. Ces nuits restent fermées.`)}</li>)}
          </ul>
        </Box>
      )}
      {!live && !can("settings") && <p className="mb-5 rounded bg-sun px-5 py-3 font-semibold">{tr("Test mode: these bookings are not real yet.", "Mode test : ces réservations ne sont pas encore réelles.")}</p>}
      {!live && can("settings") && (
        <Box className="mb-5 border-2 border-ember" title={tr("Test mode: before opening to real guests", "Mode test : avant d’ouvrir aux vrais clients")}>
          <ul className="grid gap-x-8 gap-y-1.5 md:grid-cols-2">{o.checklist.map((c) => <li key={c.id} className="flex gap-2.5"><span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${c.ok ? "bg-glass text-white" : "border-2 border-ink/40"}`}>{c.ok && "✓"}</span><span>{tr(...CHECKS[c.id])}{!c.required && <span className="text-ink/75"> ({tr("optional", "facultatif")})</span>}<span className="sr-only">: {c.ok ? tr("done", "fait") : tr("to do", "à faire")}</span></span></li>)}</ul>
          {owner && <Btn className="mt-4" disabled={!ready} onClick={() => setMode("live")}>{tr("Open to real bookings", "Ouvrir aux vraies réservations")}</Btn>}
        </Box>
      )}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {list(tr("To confirm", "À confirmer"), o.requests, (b) => shortDate(b.arrival, lang))}
        {list(tr("To check in", "Arrivées à enregistrer"), o.arriving, (b) => <span>{b.arrival < o.today && `${tr("since", "depuis le")} ${shortDate(b.arrival, lang)}, `}{b.balance ? `${tr("due", "reste")} ${mad(b.balance)}` : tr("paid", "payé")}</span>)}
        {list(tr("To check out", "Départs à enregistrer"), o.leaving, (b) => (b.balance ? <strong className="text-clay">{tr("due", "reste")} {mad(b.balance)}</strong> : tr("paid", "payé")))}
        {list(tr("Next arrivals", "Prochaines arrivées"), o.upcoming, (b) => shortDate(b.arrival, lang))}
        {list(tr("Refunds to make", "Remboursements à faire"), o.refunds, (b) => mad(b.refund_due))}
        <Box title={tr("In the house tonight", "À la maison ce soir")}><p className="text-4xl font-bold">{o.inHouse}</p><p className="mt-2">{o.unread ? <button type="button" className="underline" onClick={() => open("messages")}>{o.unread} {tr("unread messages", "messages non lus")}</button> : tr("No unread message", "Aucun message non lu")}</p>
          {(!o.mail.configured || o.mail.waiting > 0) && <p className="mt-2 text-sm font-semibold text-clay">{o.mail.configured ? `${o.mail.waiting} ${tr("e-mails waiting", "e-mails en attente")}` : tr("E-mails are not being sent: no mail account yet.", "Les e-mails ne partent pas : aucun compte relié.")}</p>}</Box>
        <Box title={tr("Beds taken, next 30 nights", "Lits occupés, 30 prochaines nuits")} className="xl:col-span-2"><Bars data={o.occupancy.map((d) => ({ date: d.date, value: Math.round(d.share * 100) }))} max={100} format={(v) => v + " %"} label={tr("Share of beds and rooms", "Part des lits et chambres")} /></Box>
        <Box title={tr("Most viewed pages, 30 days", "Pages les plus vues, 30 jours")}><ul>{o.pages.map((p) => <li key={p.page} className="flex justify-between py-0.5"><span>{p.page}</span><strong>{p.count}</strong></li>)}</ul><p className="mt-3 text-sm">{o.languages.map((l) => `${l.lang.toUpperCase()} ${l.count}`).join(", ")}</p></Box>
        <Box title={`${tr("Page views, 30 days:", "Pages vues, 30 jours :")} ${total}`} className="xl:col-span-3"><Bars data={eachNight(addDays(o.today, -29), addDays(o.today, 1)).map((d) => ({ date: d, value: byDay[d] || 0 }))} format={String} label={tr("Views per day", "Vues par jour")} /></Box>
      </div>
      {live && owner && <p className="mt-8 text-sm"><button type="button" className="underline" onClick={() => setMode("test")}>{tr("Go back to test mode", "Revenir en mode test")}</button></p>}
    </>
  );
}

/* ---------- bookings ---------- */

export function Bookings({ focus }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const can = useCan();
  const name = useStatusName();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(focus);
  const [list, reload] = useLoad(`/bookings?status=${status}&q=${encodeURIComponent(q)}`);
  const [rooms] = useLoad("/rooms");
  const room = useMemo(() => Object.fromEntries((rooms || []).map((r) => [r.id, nameOf(r.name, lang)])), [rooms, lang]);
  return (
    <>
      <Head title={tr("Bookings", "Réservations")}>{can("reports") && <><a className="rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink" href="/api/admin/export/bookings.csv">{tr("Export bookings", "Exporter les réservations")}</a><a className="rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink" href="/api/admin/export/payments.csv">{tr("Accounting export", "Export comptable")}</a></>}<Btn onClick={() => setOpen("new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      {open === "new" ? <NewBooking close={() => setOpen(null)} onDone={(b) => { setOpen(b.id); reload(); }} /> : open && <Stay key={open} id={open} rooms={rooms || []} close={() => setOpen(null)} onChange={reload} />}
      <div className="mb-4 flex flex-wrap gap-2"><input type="search" aria-label={tr("Search", "Rechercher")} placeholder={tr("Name, reference, e-mail, phone", "Nom, référence, e-mail, téléphone")} value={q} onChange={(e) => setQ(e.target.value)} className={inputClass + " !w-80 max-w-full"} />
        <select aria-label={tr("Status", "Statut")} value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass + " !w-52"}><option value="">{tr("All", "Toutes")}</option>{STATUSES.map((s) => <option key={s} value={s}>{name(s)}</option>)}</select></div>
      {list?.length ? <div className="overflow-x-auto rounded bg-white"><table className="w-full min-w-[760px] text-[15px]"><tbody>{list.map((b) => (
        <tr key={b.id} className="border-t border-ink/10 first:border-0 hover:bg-sun/25"><td className="py-3 ps-5"><button type="button" className="text-start font-semibold underline" onClick={() => { setOpen(b.id); window.scrollTo(0, 0); }}>{b.name}</button><span className="block font-mono text-xs">{b.ref}</span></td><td className="whitespace-nowrap px-3">{shortDate(b.arrival, lang)} – {shortDate(b.departure, lang)}</td><td className="px-3">{room[b.room_id]} × {b.units}</td><td className="px-3"><Status value={b.status} /></td><td className="whitespace-nowrap pe-5 text-end">{mad(b.total)}<span className="mt-1 block"><PaymentStatus value={b.payment_status} /></span></td></tr>
      ))}</tbody></table></div> : list && <Empty>{tr("No booking matches.", "Aucune réservation ne correspond.")}</Empty>}
    </>
  );
}

/* ---------- calendar ---------- */

/** Packs stays into as few rows as possible, one bed or room per row. */
function lanes(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => a.start.localeCompare(b.start))) for (let u = 0; u < it.units; u++) {
    const row = rows.find((r) => r.at(-1).end <= it.start);
    if (row) row.push(it); else rows.push([it]);
  }
  return rows;
}
export function Planning() {
  const tr = useTr();
  const { lang, open, say, ask } = useAdmin();
  const careful = useCarefulSave();
  const status = useStatusName();
  const [from, setFrom] = useState(null);
  const [c, reload] = useLoad("/calendar" + (from ? "?from=" + from : ""));
  const [block, setBlock] = useState(null);
  if (!c) return null;
  const days = eachNight(c.from, c.to);
  const at = (d) => Math.max(0, Math.min(days.length, nightsBetween(c.from, d)));
  const save = (e) => { e.preventDefault(); careful("/blocks", "POST", block).then((done) => { if (!done) return; setBlock(null); reload(); say(tr("Closed", "Fermé"), true); }, say); };
  const reopen = async (it) => {
    if (await ask({ title: tr("Reopen these dates?", "Rouvrir ces dates ?"), text: `${it.name}, ${shortDate(it.start, lang)} – ${shortDate(it.end, lang)}`, yes: tr("Reopen", "Rouvrir") })) call("/blocks/" + it.id, "DELETE").then(reload, say);
  };
  return (
    <>
      <Head title={tr("Calendar", "Calendrier")}><Btn tone="plain" onClick={() => setFrom(addDays(c.from, -28))}>←</Btn><Btn tone="plain" onClick={() => setFrom(null)}>{tr("Today", "Aujourd’hui")}</Btn><Btn tone="plain" onClick={() => setFrom(addDays(c.from, 28))}>→</Btn><Btn tone="plain" onClick={() => setBlock({ room_id: c.rooms[0]?.id, start: c.from, end: addDays(c.from, 1), units: 1, reason: "" })}>{tr("Close beds or a room", "Fermer des lits ou une chambre")}</Btn><Btn onClick={() => open("bookings", "new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      {block && <form onSubmit={save} className="mb-5 rounded border-2 border-ink bg-white p-5"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[{ k: "room_id", label: tr("Room", "Chambre"), type: "select", options: c.rooms.map((r) => [r.id, nameOf(r.name, lang)]) }, { k: "start", label: tr("From", "Du"), type: "date" }, { k: "end", label: tr("Free again on", "De nouveau libre le"), type: "date" }, { k: "units", label: tr("How many", "Combien"), type: "number" }, { k: "reason", label: tr("Reason", "Raison") }].map((f) => <Field key={f.k} f={f} value={block[f.k]} onChange={(v) => setBlock((x) => ({ ...x, [f.k]: v }))} />)}</div><div className="mt-4 flex gap-2"><Btn type="submit">{tr("Close these dates", "Fermer ces dates")}</Btn><Btn tone="plain" onClick={() => setBlock(null)}>{tr("Never mind", "Laisser")}</Btn></div></form>}
      <div className="overflow-x-auto rounded bg-white p-4"><div className="min-w-[1000px]">
        <div className="grid text-center text-xs" style={{ gridTemplateColumns: `9rem repeat(${days.length},1fr)` }}><span />{days.map((d) => <span key={d} className={[0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) ? "font-bold text-clay" : ""}>{shortDate(d, lang).split(" ").map((x) => <span key={x} className="block leading-tight">{x}</span>)}</span>)}</div>
        {c.rooms.map((r) => {
          const items = [...c.bookings.filter((b) => b.room_id === r.id).map((b) => ({ ...b, booking: true })), ...c.blocks.filter((b) => b.room_id === r.id && (!b.echo || b.uncovered_since)).map((b) => ({ ...b, name: b.reason || tr("Closed", "Fermé") }))];
          const rows = lanes(items);
          return (
            <div key={r.id} className="mt-4 border-t border-ink/20 pt-2">
              <div className="grid items-center text-center text-xs" style={{ gridTemplateColumns: `9rem repeat(${days.length},1fr)` }}><strong className="text-start text-sm">{nameOf(r.name, lang)}{!r.active && <span className="block text-xs font-normal">{tr("closed for booking", "fermée à la réservation")}</span>}</strong>{r.free.map((n, i) => <span key={i} className={`mx-px rounded py-1 ${n === 0 ? "bg-clay text-white" : n < r.units ? "bg-sun/60" : "bg-foam"}`}>{n}</span>)}</div>
              <div className="ms-36 mt-1 space-y-1">{rows.map((row, i) => <div key={i} className="relative h-7">{row.map((it, j) => {
                const [a, z] = [at(it.start), at(it.end)];
                return <button key={j} type="button" title={`${it.name}${it.booking ? ` (${status(it.status)})` : ""}, ${it.start} – ${it.end}`} onClick={() => (it.booking ? open("bookings", it.id) : !it.feed_id && reopen(it))} style={{ left: `${(a / days.length) * 100}%`, width: `calc(${((z - a) / days.length) * 100}% - 2px)` }} className={`absolute h-7 truncate rounded px-2 text-start text-xs font-semibold ${it.booking ? statusTone(it.status) : it.feed_id ? "bg-ink/70 text-white" : "bg-[repeating-linear-gradient(135deg,rgb(4_34_43/.28)_0_5px,rgb(4_34_43/.12)_5px_10px)]"}`}>{it.name}</button>;
              })}</div>)}</div>
            </div>
          );
        })}
      </div></div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <li>{tr("Numbers: free beds or rooms", "Chiffres : lits ou chambres libres")}</li>
        {["REQUESTED", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT"].map((s) => <li key={s}><Status value={s} /></li>)}
        <li><span className="rounded bg-ink/70 px-2 py-0.5 text-xs font-bold text-white">Airbnb, Booking</span></li>
        <li><span className="rounded bg-[repeating-linear-gradient(135deg,rgb(4_34_43/.28)_0_5px,rgb(4_34_43/.12)_5px_10px)] px-2 py-0.5 text-xs font-bold">{tr("Closed by the house", "Fermé par la maison")}</span></li>
      </ul>
    </>
  );
}

/* ---------- messages ---------- */

/** Holds guests' private links, so it is not for everybody. */
function SentMail() {
  const tr = useTr();
  const [mail] = useLoad("/outbox");
  const [show, setShow] = useState(null);
  if (!mail) return null;
  return (
    <>
      <h2 className="mb-3 mt-10 text-lg font-bold">{tr("E-mails written by the site", "E-mails écrits par le site")}</h2>
      {mail.length ? <ul className="divide-y divide-ink/10 rounded bg-white">{mail.map((m) => <li key={m.id}><button type="button" onClick={() => setShow(show === m.id ? null : m.id)} className="flex w-full flex-wrap justify-between gap-x-6 px-5 py-3 text-start hover:bg-sun/25"><span>{m.subject}<span className="block text-sm text-ink/75">{m.recipient}</span></span><span className={`text-sm font-semibold ${m.sent ? "" : "text-clay"}`}>{m.sent ? `${tr("sent", "envoyé")} ${m.sent.slice(0, 16).replace("T", " ")}` : m.error || tr("waiting", "en attente")}</span></button>{show === m.id && <iframe title={m.subject} sandbox="" srcDoc={m.html} className="h-[600px] w-full border-t border-ink/10" />}</li>)}</ul> : <Empty>{tr("None yet.", "Aucun.")}</Empty>}
    </>
  );
}

export function Messages() {
  const tr = useTr();
  const [list, reload] = useLoad("/messages");
  const can = useCan();
  if (!list) return null;
  return (
    <>
      <Head title="Messages" />
      {list.length ? <ul className="space-y-2">{list.map((m) => (
        <li key={m.id}><details className="rounded bg-white" onToggle={(e) => e.currentTarget.open && !m.read && call(`/messages/${m.id}/read`, "POST", {}).then(reload)}>
          <summary className={`cursor-pointer px-5 py-3.5 ${m.read ? "" : "font-bold"}`}>{m.subject} <span className="text-sm font-normal text-ink/75">{m.email}, {m.created.slice(0, 10)}</span></summary>
          <dl className="space-y-2 px-5 pb-5">{Object.entries(m.fields).map(([k, v]) => <div key={k}><dt className="text-sm text-ink/75">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}<a className="inline-block font-semibold underline" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: " + m.subject)}`}>{tr("Reply", "Répondre")}</a></dl>
        </details></li>
      ))}</ul> : <Empty>{tr("No message yet.", "Aucun message.")}</Empty>}
      {can("settings") && <SentMail />}
    </>
  );
}
