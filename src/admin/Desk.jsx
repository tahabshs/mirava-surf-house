import { useEffect, useMemo, useState } from "react";
import { addDays, eachNight, nightsBetween } from "../../shared/stay.js";
import { Box, Btn, call, Empty, Field, Head, inputClass, mad, nameOf, shortDate, Status, STATUSES, useAdmin, useLoad, useStatusName, useTr } from "./kit.jsx";

/* ---------- today ---------- */

const CHECKS = {
  rooms: ["Replace the example rooms with yours (Rooms)", "Remplacer les chambres d’exemple par les vôtres (Chambres)"],
  activities: ["Replace the example activities and prices (Activities)", "Remplacer les activités et prix d’exemple (Activités)"],
  email: ["Give the house e-mail address (Settings)", "Indiquer l’e-mail de la maison (Réglages)"],
  company: ["Fill in company name, address and ICE (Settings)", "Remplir société, adresse et ICE (Réglages)"],
  smtp: ["Connect a mail account (SMTP in the .env file)", "Relier un compte e-mail (SMTP dans le fichier .env)"],
  siteUrl: ["Set the public address (SITE_URL in the .env file)", "Indiquer l’adresse publique (SITE_URL dans le fichier .env)"],
  whatsapp: ["WhatsApp number (Settings)", "Numéro WhatsApp (Réglages)"], payment: ["CMI card payment. Without it, guests send requests that you confirm", "Paiement CMI. Sans lui, les clients envoient des demandes à confirmer"],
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
  const { lang, open, say } = useAdmin();
  const [o, reload] = useLoad("/overview");
  if (!o) return null;
  const row = (b, right) => <li key={b.id}><button type="button" onClick={() => open("bookings", b.id)} className="flex w-full items-center justify-between gap-4 py-2 text-start hover:underline"><span><strong>{b.name}</strong>{b.guests && <span className="text-ink/75">, {b.guests} pers.</span>}</span><span>{right}</span></button></li>;
  const list = (title, rows, right) => <Box title={title}>{rows.length ? <ul className="divide-y divide-ink/10">{rows.map((b) => row(b, right(b)))}</ul> : <p className="text-ink/75">{tr("None", "Aucun")}</p>}</Box>;
  const live = o.mode === "live";
  const ready = o.checklist.every((c) => c.ok || !c.required);
  const setMode = (mode) => {
    if (mode === "live" && !window.confirm(tr("Open the site to real bookings? Test bookings stop counting.", "Ouvrir le site aux vraies réservations ? Les réservations de test ne compteront plus."))) return;
    call("/mode", "PUT", { mode }).then(() => { reload(); say(tr("Done", "C’est fait"), true); }, say);
  };
  const byDay = Object.fromEntries(o.visits.map((v) => [v.day, v.count]));
  const total = o.visits.reduce((n, v) => n + v.count, 0);
  return (
    <>
      <Head title={tr("Today", "Aujourd’hui")}><Btn tone="plain" onClick={() => open("planning")}>{tr("Calendar", "Calendrier")}</Btn><Btn onClick={() => open("bookings", "new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      {o.conflicts.length > 0 && <Box className="mb-5 !bg-clay text-white" title={tr("Paid, but the bed was gone. Call the guest and release or capture the payment in your CMI account.", "Payé, mais le lit n’était plus libre. Appelez le client et libérez ou encaissez le paiement dans votre espace CMI.")}><ul>{o.conflicts.map((b) => row(b, mad(b.amount)))}</ul></Box>}
      {!live && (
        <Box className="mb-5 border-2 border-ember" title={tr("Test mode: before opening to real guests", "Mode test : avant d’ouvrir aux vrais clients")}>
          <ul className="grid gap-x-8 gap-y-1.5 md:grid-cols-2">{o.checklist.map((c) => <li key={c.id} className="flex gap-2.5"><span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${c.ok ? "bg-glass text-white" : "border-2 border-ink/40"}`}>{c.ok && "✓"}</span><span>{tr(...CHECKS[c.id])}{!c.required && <span className="text-ink/75"> ({tr("optional", "facultatif")})</span>}<span className="sr-only">: {c.ok ? tr("done", "fait") : tr("to do", "à faire")}</span></span></li>)}</ul>
          <Btn className="mt-4" disabled={!ready} onClick={() => setMode("live")}>{tr("Open to real bookings", "Ouvrir aux vraies réservations")}</Btn>
        </Box>
      )}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {list(tr("To confirm", "À confirmer"), o.requests, (b) => shortDate(b.arrival, lang))}
        {list(tr("Arriving today", "Arrivées du jour"), o.arriving, (b) => <span>{b.total > b.paid ? `${tr("due", "reste")} ${mad(b.total - b.paid)}` : tr("paid", "payé")}</span>)}
        {list(tr("Leaving today", "Départs du jour"), o.leaving, () => "")}
        {list(tr("Next arrivals", "Prochaines arrivées"), o.upcoming, (b) => shortDate(b.arrival, lang))}
        {list(tr("Refunds to make", "Remboursements à faire"), o.refunds, (b) => mad(b.refund_due))}
        <Box title={tr("In the house tonight", "À la maison ce soir")}><p className="text-4xl font-bold">{o.inHouse}</p><p className="mt-2">{o.unread ? <button type="button" className="underline" onClick={() => open("messages")}>{o.unread} {tr("unread messages", "messages non lus")}</button> : tr("No unread message", "Aucun message non lu")}</p>
          {(!o.mail.configured || o.mail.waiting > 0) && <p className="mt-2 text-sm font-semibold text-clay">{o.mail.configured ? `${o.mail.waiting} ${tr("e-mails waiting", "e-mails en attente")}` : tr("E-mails are not being sent: no mail account yet.", "Les e-mails ne partent pas : aucun compte relié.")}</p>}</Box>
        <Box title={tr("Beds taken, next 30 nights", "Lits occupés, 30 prochaines nuits")} className="xl:col-span-2"><Bars data={o.occupancy.map((d) => ({ date: d.date, value: Math.round(d.share * 100) }))} max={100} format={(v) => v + " %"} label={tr("Share of beds and rooms", "Part des lits et chambres")} /></Box>
        <Box title={tr("Most viewed pages, 30 days", "Pages les plus vues, 30 jours")}><ul>{o.pages.map((p) => <li key={p.page} className="flex justify-between py-0.5"><span>{p.page}</span><strong>{p.count}</strong></li>)}</ul><p className="mt-3 text-sm">{o.languages.map((l) => `${l.lang.toUpperCase()} ${l.count}`).join(", ")}</p></Box>
        <Box title={`${tr("Page views, 30 days", "Pages vues, 30 jours")}: ${total}`} className="xl:col-span-3"><Bars data={eachNight(addDays(o.today, -29), addDays(o.today, 1)).map((d) => ({ date: d, value: byDay[d] || 0 }))} format={String} label={tr("Views per day", "Vues par jour")} /></Box>
      </div>
      {live && <p className="mt-8 text-sm"><button type="button" className="underline" onClick={() => setMode("test")}>{tr("Go back to test mode", "Revenir en mode test")}</button></p>}
    </>
  );
}

/* ---------- bookings ---------- */

function NewBooking({ onDone, close }) {
  const tr = useTr();
  const { lang, say } = useAdmin();
  const [rooms] = useLoad("/rooms");
  const [b, setB] = useState({ arrival: "", departure: "", guests: 1, roomId: 0, name: "", email: "", phone: "", notes: "", lang: "fr", profile: "international" });
  const [price, setPrice] = useState(null);
  const key = JSON.stringify([b.arrival, b.departure, b.guests, b.roomId]);
  useEffect(() => { let on = true; setPrice(null); if (b.arrival && b.departure && b.roomId) call("/quote", "POST", b).then((q) => on && setPrice(q.total), (e) => on && setPrice(e)); return () => { on = false; }; }, [key]);
  if (!rooms) return null;
  const fields = [
    { k: "arrival", label: tr("Arrival", "Arrivée"), type: "date" }, { k: "departure", label: tr("Departure", "Départ"), type: "date" }, { k: "guests", label: tr("Guests", "Personnes"), type: "number" },
    { k: "roomId", label: tr("Room", "Chambre"), type: "select", options: [[0, "–"], ...rooms.filter((r) => r.active).map((r) => [r.id, nameOf(r.name, lang)])] },
    { k: "name", label: tr("Name", "Nom") }, { k: "phone", label: tr("Phone", "Téléphone") }, { k: "email", label: tr("E-mail (optional)", "E-mail (facultatif)") },
    { k: "lang", label: tr("Guest’s language", "Langue du client"), type: "select", options: [["fr", "Français"], ["en", "English"], ["ar", "العربية"]] }, { k: "notes", label: tr("Note", "Note"), type: "area" },
  ];
  return (
    <Box title={tr("New booking (phone, WhatsApp, walk-in)", "Nouvelle réservation (téléphone, WhatsApp, sur place)")} className="mb-6">
      <form onSubmit={(e) => { e.preventDefault(); call("/bookings", "POST", b).then((x) => { say(tr("Booking created", "Réservation créée"), true); onDone(x); }, say); }}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{fields.map((f) => <Field key={f.k} f={f} value={b[f.k]} onChange={(v) => setB((x) => ({ ...x, [f.k]: v }))} />)}</div>
        <div className="mt-5 flex items-center gap-3"><Btn type="submit">{tr("Create", "Créer")}</Btn><Btn tone="plain" onClick={close}>{tr("Close", "Fermer")}</Btn><strong className={typeof price === "object" && price ? "text-clay" : ""}>{typeof price === "number" ? mad(price) : price ? tr("Not available", "Non disponible") : ""}</strong></div>
      </form>
    </Box>
  );
}

const WORDS = { cash: ["Cash", "Espèces"], card: ["Card", "Carte"], transfer: ["Transfer", "Virement"], cmi: ["CMI card", "Carte CMI"], demo: ["Test", "Test"], paid: ["Received", "Reçu"], started: ["Not finished", "Non terminé"], failed: ["Refused", "Refusé"], refund: ["Refund", "Remboursement"], conflict: ["Bed was gone", "Lit plus libre"] };

function Detail({ id, close, onChange }) {
  const tr = useTr();
  const { lang, say } = useAdmin();
  const [b, , setB] = useLoad("/bookings/" + id);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");
  const word = (w) => (WORDS[w] ? tr(...WORDS[w]) : w);
  useEffect(() => { if (b) setNote(b.staff_note); }, [b?.id]);
  if (!b) return null;
  const act = (action, body = {}) => call(`/bookings/${b.id}/${action}`, "POST", body).then((x) => { setB(x); setAmount(""); onChange(); say(tr("Saved", "Enregistré"), true); }, say);
  const active = ["confirmed", "requested", "pending"].includes(b.status);
  const info = [[tr("Arrival", "Arrivée"), shortDate(b.arrival, lang)], [tr("Departure", "Départ"), shortDate(b.departure, lang)], [tr("Guests", "Personnes"), b.guests], [tr("Profile", "Profil"), b.profile === "moroccan" ? tr("Moroccan: check ID", "Marocain : vérifier la pièce") : tr("International", "International")], [tr("Phone", "Téléphone"), <a key="p" className="underline" href={`https://wa.me/${b.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{b.phone}</a>], ["E-mail", b.email && <a key="e" className="underline" href={"mailto:" + b.email}>{b.email}</a>], [tr("Language", "Langue"), b.lang.toUpperCase()], [tr("Guest’s message", "Message du client"), b.notes]].filter(([, v]) => v);
  const cancel = () => {
    const back = window.prompt(tr("Amount to refund, in MAD (up to what was paid)", "Montant à rembourser, en MAD (au plus ce qui a été payé)"), String(b.paid));
    if (back === null) return;
    if (!/^\d+$/.test(back.trim()) || Number(back) > b.paid) { say({ code: "amount" }); return; }
    act("cancel", { amount: Number(back) });
  };
  return (
    <Box className="mb-6 border-2 border-ink">
      <div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold">{b.name}</h2><Status value={b.status} /><span className="font-mono text-sm">{b.ref}</span><Btn tone="plain" className="ms-auto" onClick={close}>{tr("Close", "Fermer")}</Btn></div>
      <div className="mt-5 grid gap-8 lg:grid-cols-3">
        <dl className="space-y-1.5">{info.map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-2"><dt className="text-ink/75">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl>
        <div><ul className="space-y-1">{b.lines.map((l, i) => <li key={i} className="flex justify-between gap-4"><span>{l.type === "promo" ? l.code : nameOf(l.name, lang)}{l.days && <span className="block text-sm text-ink/75">{l.qty} × {l.days.map((d) => shortDate(d, lang)).join(", ")}</span>}</span><span className="whitespace-nowrap">{mad(l.amount)}</span></li>)}</ul>
          <p className="mt-3 flex justify-between border-t border-ink/20 pt-2 font-bold"><span>Total</span>{mad(b.total)}</p><p className="flex justify-between"><span>{tr("Paid", "Payé")}</span>{mad(b.paid)}</p><p className="flex justify-between font-bold"><span>{tr("Left to pay", "Reste à payer")}</span>{mad(active ? Math.max(0, b.total - b.paid) : 0)}</p>
          {b.refund_due > 0 && <p className="mt-2 flex justify-between font-bold text-clay"><span>{tr("Refund to make", "Remboursement à faire")}</span>{mad(b.refund_due)}</p>}</div>
        <div className="space-y-4">
          {b.status === "requested" && <Btn onClick={() => act("confirm")}>{tr("Confirm this request", "Confirmer la demande")}</Btn>}
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-28"><label htmlFor="am" className="text-sm font-semibold">MAD</label><input id="am" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} className={inputClass} /></div>
            <select aria-label={tr("Method", "Mode")} value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass + " !w-32"}>{[["cash", tr("Cash", "Espèces")], ["card", tr("Card", "Carte")], ["transfer", tr("Transfer", "Virement")]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <Btn tone="plain" disabled={!amount} onClick={() => act("payment", { amount: Number(amount), method })}>{tr("Record payment", "Noter le paiement")}</Btn>
            {b.paid > 0 && <Btn tone="plain" disabled={!amount} onClick={() => act("refund", { amount: Number(amount) })}>{tr("Record refund", "Noter le remboursement")}</Btn>}
          </div>
          <p className="text-xs text-ink/75">{tr("Card refunds are made in your CMI account, then recorded here.", "Les remboursements carte se font dans votre espace CMI, puis se notent ici.")}</p>
          <div><label htmlFor="sn" className="text-sm font-semibold">{tr("Private note", "Note interne")}</label><textarea id="sn" rows="2" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== b.staff_note && act("note", { note })} className={inputClass} /></div>
          {active && <Btn tone="danger" onClick={cancel}>{tr("Cancel the booking", "Annuler la réservation")}</Btn>}
        </div>
      </div>
      {b.payments.length > 0 && <div className="mt-6 overflow-x-auto"><table className="w-full text-sm"><tbody>{b.payments.map((p) => <tr key={p.id} className="border-t border-ink/15"><td className="py-1.5">{p.created.slice(0, 16).replace("T", " ")}</td><td>{word(p.method)}</td><td>{word(p.status)}</td><td>{p.detail}</td><td className="text-end font-semibold">{mad(p.amount)}</td></tr>)}</tbody></table></div>}
      <h3 className="mb-2 mt-6 font-bold">{tr("Check-in form (for the overnight stay declaration)", "Fiche d’arrivée (pour la télédéclaration des nuitées)")}</h3>
      {b.checkin ? <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm"><thead><tr className="text-start">{[tr("Name", "Nom"), tr("Born", "Né(e) le"), tr("Nationality", "Nationalité"), "Document", "N°", tr("Residence", "Résidence"), tr("From", "Provenance"), tr("To", "Destination"), tr("Entry stamp", "Tampon")].map((h) => <th key={h} className="pe-4 text-start">{h}</th>)}</tr></thead><tbody>{b.checkin.data.map((g, i) => <tr key={i} className="border-t border-ink/15">{["name", "birth", "nationality", "documentType", "documentNumber", "residence", "from", "to", "entry"].map((k) => <td key={k} className="py-1.5 pe-4">{g[k]}</td>)}</tr>)}</tbody></table></div> : <p className="text-ink/75">{tr("Not filled in yet.", "Pas encore remplie.")}</p>}
    </Box>
  );
}

export function Bookings({ focus }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const name = useStatusName();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(focus);
  const [list, reload] = useLoad(`/bookings?status=${status}&q=${encodeURIComponent(q)}`);
  const [rooms] = useLoad("/rooms");
  const room = useMemo(() => Object.fromEntries((rooms || []).map((r) => [r.id, nameOf(r.name, lang)])), [rooms, lang]);
  return (
    <>
      <Head title={tr("Bookings", "Réservations")}><a className="rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink" href="/api/admin/export/bookings.csv">{tr("Export bookings", "Exporter les réservations")}</a><a className="rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink" href="/api/admin/export/payments.csv">{tr("Accounting export", "Export comptable")}</a><Btn onClick={() => setOpen("new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      {open === "new" ? <NewBooking close={() => setOpen(null)} onDone={(b) => { setOpen(b.id); reload(); }} /> : open && <Detail key={open} id={open} close={() => setOpen(null)} onChange={reload} />}
      <div className="mb-4 flex flex-wrap gap-2"><input type="search" aria-label={tr("Search", "Rechercher")} placeholder={tr("Name, reference, e-mail, phone", "Nom, référence, e-mail, téléphone")} value={q} onChange={(e) => setQ(e.target.value)} className={inputClass + " !w-80 max-w-full"} />
        <select aria-label={tr("Status", "Statut")} value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass + " !w-52"}><option value="">{tr("All", "Toutes")}</option>{STATUSES.map((s) => <option key={s} value={s}>{name(s)}</option>)}</select></div>
      {list?.length ? <div className="overflow-x-auto rounded bg-white"><table className="w-full min-w-[760px] text-[15px]"><tbody>{list.map((b) => (
        <tr key={b.id} className="border-t border-ink/10 first:border-0 hover:bg-sun/25"><td className="py-3 ps-5"><button type="button" className="text-start font-semibold underline" onClick={() => { setOpen(b.id); window.scrollTo(0, 0); }}>{b.name}</button><span className="block font-mono text-xs">{b.ref}</span></td><td className="whitespace-nowrap px-3">{shortDate(b.arrival, lang)} – {shortDate(b.departure, lang)}</td><td className="px-3">{room[b.room_id]} × {b.units}</td><td className="px-3"><Status value={b.status} /></td><td className="whitespace-nowrap pe-5 text-end">{mad(b.total)}<span className="block text-xs">{tr("paid", "payé")} {mad(b.paid)}</span></td></tr>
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
  const { lang, open, say } = useAdmin();
  const [from, setFrom] = useState(null);
  const [c, reload] = useLoad("/calendar" + (from ? "?from=" + from : ""));
  const [block, setBlock] = useState(null);
  if (!c) return null;
  const days = eachNight(c.from, c.to);
  const at = (d) => Math.max(0, Math.min(days.length, nightsBetween(c.from, d)));
  const save = (e) => { e.preventDefault(); call("/blocks", "POST", block).then(() => { setBlock(null); reload(); say(tr("Closed", "Fermé"), true); }, say); };
  return (
    <>
      <Head title={tr("Calendar", "Calendrier")}><Btn tone="plain" onClick={() => setFrom(addDays(c.from, -28))}>←</Btn><Btn tone="plain" onClick={() => setFrom(null)}>{tr("Today", "Aujourd’hui")}</Btn><Btn tone="plain" onClick={() => setFrom(addDays(c.from, 28))}>→</Btn><Btn tone="plain" onClick={() => setBlock({ room_id: c.rooms[0]?.id, start: c.from, end: addDays(c.from, 1), units: 1, reason: "" })}>{tr("Close beds or a room", "Fermer des lits ou une chambre")}</Btn><Btn onClick={() => open("bookings", "new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      {block && <form onSubmit={save} className="mb-5 rounded border-2 border-ink bg-white p-5"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[{ k: "room_id", label: tr("Room", "Chambre"), type: "select", options: c.rooms.map((r) => [r.id, nameOf(r.name, lang)]) }, { k: "start", label: tr("From", "Du"), type: "date" }, { k: "end", label: tr("Free again on", "De nouveau libre le"), type: "date" }, { k: "units", label: tr("How many", "Combien"), type: "number" }, { k: "reason", label: tr("Reason", "Raison") }].map((f) => <Field key={f.k} f={f} value={block[f.k]} onChange={(v) => setBlock((x) => ({ ...x, [f.k]: v }))} />)}</div><div className="mt-4 flex gap-2"><Btn type="submit">{tr("Close these dates", "Fermer ces dates")}</Btn><Btn tone="plain" onClick={() => setBlock(null)}>{tr("Never mind", "Laisser")}</Btn></div></form>}
      <div className="overflow-x-auto rounded bg-white p-4"><div className="min-w-[1000px]">
        <div className="grid text-center text-xs" style={{ gridTemplateColumns: `9rem repeat(${days.length},1fr)` }}><span />{days.map((d) => <span key={d} className={[0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) ? "font-bold text-clay" : ""}>{shortDate(d, lang).split(" ").map((x) => <span key={x} className="block leading-tight">{x}</span>)}</span>)}</div>
        {c.rooms.map((r) => {
          const items = [...c.bookings.filter((b) => b.room_id === r.id).map((b) => ({ ...b, start: b.arrival, end: b.departure, booking: true })), ...c.blocks.filter((b) => b.room_id === r.id && !b.echo).map((b) => ({ ...b, name: b.reason || tr("Closed", "Fermé") }))];
          const rows = lanes(items);
          return (
            <div key={r.id} className="mt-4 border-t border-ink/20 pt-2">
              <div className="grid items-center text-center text-xs" style={{ gridTemplateColumns: `9rem repeat(${days.length},1fr)` }}><strong className="text-start text-sm">{nameOf(r.name, lang)}</strong>{r.free.map((n, i) => <span key={i} className={`mx-px rounded py-1 ${n === 0 ? "bg-clay text-white" : n < r.units ? "bg-sun/60" : "bg-foam"}`}>{n}</span>)}</div>
              <div className="ms-36 mt-1 space-y-1">{rows.map((row, i) => <div key={i} className="relative h-7">{row.map((it, j) => {
                const [a, z] = [at(it.start), at(it.end)];
                return <button key={j} type="button" title={`${it.name}, ${it.start} – ${it.end}`} onClick={() => (it.booking ? open("bookings", it.id) : !it.feed_id && window.confirm(tr("Reopen these dates?", "Rouvrir ces dates ?")) && call("/blocks/" + it.id, "DELETE").then(reload, say))} style={{ left: `${(a / days.length) * 100}%`, width: `calc(${((z - a) / days.length) * 100}% - 2px)` }} className={`absolute h-7 truncate rounded px-2 text-start text-xs font-semibold ${!it.booking ? "bg-ink/20" : it.status === "confirmed" ? "bg-glass text-white" : "bg-sun"}`}>{it.name}</button>;
              })}</div>)}</div>
            </div>
          );
        })}
      </div></div>
      <p className="mt-3 text-sm">{tr("The numbers show free beds or rooms. Green: confirmed. Orange: held. Grey: closed, or booked on Airbnb or Booking.com.", "Les chiffres indiquent les lits ou chambres libres. Vert : confirmé. Orange : en attente. Gris : fermé, ou réservé sur Airbnb ou Booking.com.")}</p>
    </>
  );
}

/* ---------- messages ---------- */

export function Messages() {
  const tr = useTr();
  const [list, reload] = useLoad("/messages");
  const [mail] = useLoad("/outbox");
  const [show, setShow] = useState(null);
  if (!list || !mail) return null;
  return (
    <>
      <Head title="Messages" />
      {list.length ? <ul className="space-y-2">{list.map((m) => (
        <li key={m.id}><details className="rounded bg-white" onToggle={(e) => e.currentTarget.open && !m.read && call(`/messages/${m.id}/read`, "POST", {}).then(reload)}>
          <summary className={`cursor-pointer px-5 py-3.5 ${m.read ? "" : "font-bold"}`}>{m.subject} <span className="text-sm font-normal text-ink/75">{m.email}, {m.created.slice(0, 10)}</span></summary>
          <dl className="space-y-2 px-5 pb-5">{Object.entries(m.fields).map(([k, v]) => <div key={k}><dt className="text-sm text-ink/75">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}<a className="inline-block font-semibold underline" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: " + m.subject)}`}>{tr("Reply", "Répondre")}</a></dl>
        </details></li>
      ))}</ul> : <Empty>{tr("No message yet.", "Aucun message.")}</Empty>}
      <h2 className="mb-3 mt-10 text-lg font-bold">{tr("E-mails written by the site", "E-mails écrits par le site")}</h2>
      {mail.length ? <ul className="divide-y divide-ink/10 rounded bg-white">{mail.map((m) => <li key={m.id}><button type="button" onClick={() => setShow(show === m.id ? null : m.id)} className="flex w-full flex-wrap justify-between gap-x-6 px-5 py-3 text-start hover:bg-sun/25"><span>{m.subject}<span className="block text-sm text-ink/75">{m.recipient}</span></span><span className={`text-sm font-semibold ${m.sent ? "" : "text-clay"}`}>{m.sent ? `${tr("sent", "envoyé")} ${m.sent.slice(0, 16).replace("T", " ")}` : m.error || tr("waiting", "en attente")}</span></button>{show === m.id && <iframe title={m.subject} sandbox="" srcDoc={m.html} className="h-[600px] w-full border-t border-ink/10" />}</li>)}</ul> : <Empty>{tr("None yet.", "Aucun.")}</Empty>}
    </>
  );
}
