import { useEffect, useState } from "react";
import ChangeStay from "./ChangeStay.jsx";
import { LateCalendar } from "./errors.jsx";
import Payments from "./Payments.jsx";
import { Box, Btn, call, Field, inputClass, currency, money, nameOf, shortDate, Status, useAdmin, useCan, useLoad, usePlaceName, useStatusName, useTr } from "./kit.jsx";

const LANGUAGES = [["fr", "Français"], ["en", "English"], ["ar", "العربية"]];

export function NewBooking({ onDone, close }) {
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
    { k: "lang", label: tr("Guest’s language", "Langue du client"), type: "select", options: LANGUAGES }, { k: "notes", label: tr("Note", "Note"), type: "area" },
  ];
  return (
    <Box title={tr("New booking (phone, WhatsApp, walk-in)", "Nouvelle réservation (téléphone, WhatsApp, sur place)")} className="mb-6">
      <form onSubmit={(e) => { e.preventDefault(); call("/bookings", "POST", b).then((x) => { say(tr("Booking created", "Réservation créée"), true); onDone(x); }, say); }}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{fields.map((f) => <Field key={f.k} f={f} value={b[f.k]} onChange={(v) => setB((x) => ({ ...x, [f.k]: v }))} />)}</div>
        <div className="mt-5 flex items-center gap-3"><Btn type="submit">{tr("Create", "Créer")}</Btn><Btn tone="plain" onClick={close}>{tr("Close", "Fermer")}</Btn><strong className={typeof price === "object" && price ? "text-clay" : ""}>{typeof price === "number" ? money(price) : price ? tr("Not available", "Non disponible") : ""}</strong></div>
        <p className="mt-3 text-sm">{b.email ? tr("The guest receives a confirmation by e-mail.", "Le client reçoit une confirmation par e-mail.") : tr("Without an e-mail address, the guest receives nothing from the site.", "Sans adresse e-mail, le client ne reçoit rien du site.")}</p>
      </form>
    </Box>
  );
}

const EVENTS = {
  created: ["Created", "Créée"], confirmed: ["Confirmed", "Confirmée"], rejected: ["Declined", "Refusée"], cancelled: ["Cancelled", "Annulée"], expired: ["Expired without an answer", "Expirée sans réponse"],
  places: ["Bed or room changed", "Lit ou chambre changé"], checked_in: ["Checked in", "Arrivée enregistrée"], checked_out: ["Checked out", "Départ enregistré"], no_show: ["Did not come", "Non présentée"], undone: ["Last step taken back", "Dernière étape annulée"],
  changed: ["Stay changed", "Séjour modifié"], contact: ["Contact details changed", "Coordonnées modifiées"], note: ["Private note changed", "Note interne modifiée"],
  deposit: ["Deposit written down", "Acompte noté"], payment: ["Payment written down", "Paiement noté"], refund: ["Refund written down", "Remboursement noté"], correction: ["Payment line corrected", "Ligne de paiement corrigée"],
};
function History({ events, rooms }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const room = (id) => nameOf(rooms.find((r) => r.id === id)?.name, lang);
  const FACTS = { arrival: [tr("arrival", "arrivée"), (d) => shortDate(d, lang)], departure: [tr("departure", "départ"), (d) => shortDate(d, lang)], guests: [tr("guests", "personnes"), String], room_id: [tr("room", "chambre"), room], total: ["total", money] };
  const details = ({ data }) => [
    ...Object.entries(FACTS).filter(([k]) => Array.isArray(data[k])).map(([k, [label, show]]) => `${label} ${show(data[k][0])} → ${show(data[k][1])}`),
    data.places && `${tr("number", "numéro")} ${data.places}`, data.activities && tr("activities", "activités"), data.amount && money(data.amount), data.refund > 0 && `${tr("to give back", "à rendre")} ${money(data.refund)}`, data.reason && `“${data.reason}”`,
  ].filter(Boolean).join(", ");
  return (
    <details className="mt-8 border-t border-ink/20 pt-5">
      <summary className="cursor-pointer text-lg font-bold">{tr("History", "Historique")} ({events.length})</summary>
      <ol className="mt-3 space-y-1.5 text-sm">{events.map((e) => <li key={e.id} className="grid gap-x-4 sm:grid-cols-[11rem_1fr]"><time dateTime={e.at} className="text-ink/75">{new Date(e.at).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</time><span><strong>{EVENTS[e.action] ? tr(...EVENTS[e.action]) : e.action}</strong> · {e.author}{details(e) && <span className="block">{details(e)}</span>}</span></li>)}</ol>
    </details>
  );
}

const IDENTITY = ["name", "birth", "nationality", "documentType", "documentNumber", "residence", "from", "to", "entry"];
/** Identity details are fetched only when someone asks to see them, and the server writes down who did. */
function CheckinForm({ booking: b }) {
  const tr = useTr();
  const { say } = useAdmin();
  const [guests, setGuests] = useState(null);
  const heads = [tr("Name", "Nom"), tr("Born", "Né(e) le"), tr("Nationality", "Nationalité"), "Document", "N°", tr("Residence", "Résidence"), tr("From", "Provenance"), tr("To", "Destination"), tr("Entry stamp", "Tampon")];
  return (
    <>
      <h3 className="mb-2 mt-8 border-t border-ink/20 pt-5 text-lg font-bold">{tr("Check-in form (for the overnight stay declaration)", "Fiche d’arrivée (pour la télédéclaration des nuitées)")}</h3>
      <p className="mb-3 max-w-2xl">{tr("On the day guests arrive, declare each of them on the official portal and have them sign their guest form. Keep the signed forms for one year. This site does neither for you.", "Le jour de l’arrivée, déclarez chaque client sur le portail officiel et faites-lui signer son bulletin d’hébergement. Gardez les bulletins signés un an. Ce site ne fait ni l’un ni l’autre à votre place.")}</p>
      {!b.checkin && <p className="text-ink/75">{tr("Not filled in yet.", "Pas encore remplie.")}</p>}
      {b.checkin && !b.checkin.open && <p className="text-ink/75">{tr("Filled in. You can open it from the day of arrival until the guest leaves.", "Remplie. Vous pourrez l’ouvrir du jour d’arrivée jusqu’au départ du client.")}</p>}
      {b.checkin?.open && !guests && <><p className="mb-3 text-ink/75">{tr("Identity details. Opening them is recorded.", "Pièces d’identité. Chaque ouverture est enregistrée.")}</p><Btn tone="plain" onClick={() => call(`/bookings/${b.id}/identity`).then((x) => setGuests(x.guests), say)}>{tr("Show the details", "Afficher les informations")}</Btn></>}
      {guests && <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm"><thead><tr>{heads.map((h) => <th key={h} className="pe-4 text-start">{h}</th>)}</tr></thead><tbody>{guests.map((g, i) => <tr key={i} className="border-t border-ink/15">{IDENTITY.map((k) => <td key={k} className="py-1.5 pe-4">{g[k]}</td>)}</tr>)}</tbody></table></div>}
    </>
  );
}

/** One booking, with only the actions the server allows today. */
export default function Stay({ id, rooms, close, onChange }) {
  const tr = useTr();
  const { lang, say, ask, open } = useAdmin();
  const statusName = useStatusName();
  const placeName = usePlaceName();
  const can = useCan();
  const [b, , setB] = useLoad("/bookings/" + id);
  const [note, setNote] = useState("");
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (b) setNote(b.staff_note); }, [b?.id]);
  if (!b) return null;
  const saved = (x) => { setB(x); onChange(); };
  const act = (action, body = {}) => {
    setBusy(true);
    return call(`/bookings/${b.id}/${action}`, "POST", body).then((x) => { saved(x); say(tr("Saved", "Enregistré"), true); }, (error) => { say(error); return call("/bookings/" + b.id).then(setB, () => {}); }).finally(() => setBusy(false));
  };
  const why = { k: "reason", label: tr("Why? (only the team sees this)", "Pourquoi ? (visible par l’équipe seulement)"), required: true };
  const mailed = b.email ? tr("The guest receives an e-mail.", "Le client reçoit un e-mail.") : tr("No e-mail address: tell the guest yourself.", "Pas d’adresse e-mail : prévenez le client vous-même.");
  const confirm = async () => {
    if (!b.doubts.length) return act("confirm");
    const names = [...new Set(b.doubts.map((d) => d.channel))].join(", ");
    const checked = await ask({
      title: tr(`Did you check on ${names}?`, `Avez-vous vérifié sur ${names} ?`), yes: tr("Checked: confirm", "Vérifié : confirmer"),
      text: `${b.doubts.map((d) => `${d.channel}: ${shortDate(d.start, lang)} – ${shortDate(d.end, lang)}`).join("\n")}\n\n${tr("This is usually this request coming back from their calendar. If a guest really booked there, the place is sold twice: decline this request.", "Le plus souvent, c’est cette demande qui revient par leur calendrier. Si un client a vraiment réservé là-bas, la place est vendue deux fois : refusez cette demande.")}`,
    });
    if (checked) act("confirm", { checked: true });
  };
  const reject = async () => { const a = await ask({ title: tr("Decline this request?", "Refuser cette demande ?"), text: `${tr("Its place becomes free again.", "Sa place redevient libre.")} ${mailed}`, fields: [why], yes: tr("Decline", "Refuser"), danger: true }); if (a) act("reject", a); };
  const cancel = async () => {
    const a = await ask({
      title: tr("Cancel this booking?", "Annuler cette réservation ?"), text: `${tr("Its place becomes free again.", "Sa place redevient libre.")} ${mailed}`, danger: true, yes: tr("Cancel the booking", "Annuler la réservation"), start: { refund: b.paid },
      fields: [why, ...(b.paid > 0 ? [{ k: "refund", type: "number", required: true, label: tr(`To give back, in ${currency()} (received: ${money(b.paid)})`, `À rendre, en ${currency()} (reçu : ${money(b.paid)})`), hint: tr("Give the money back yourself, then write the refund down here.", "Rendez l’argent vous-même, puis notez le remboursement ici.") }] : [])],
    });
    if (a) act("cancel", a);
  };
  const noShow = async () => { if (await ask({ title: tr("The guest did not come?", "Le client n’est pas venu ?"), text: tr("The remaining nights become free again. You can take this back.", "Les nuits restantes redeviennent libres. Vous pourrez revenir en arrière."), yes: tr("Did not come", "Non présenté"), danger: true })) act("noshow"); };
  const checkOut = async () => { if (!b.balance || await ask({ title: tr(`${money(b.balance)} still to pay`, `Il reste ${money(b.balance)} à payer`), text: tr("You can check out now and record the payment later.", "Vous pouvez enregistrer le départ et noter le paiement plus tard."), yes: tr("Check out anyway", "Enregistrer le départ quand même") })) act("checkout"); };
  const kind = rooms.find((r) => r.id === b.room_id)?.kind;
  /** The numbers the guests may take: `start` is ticked already. */
  const askPlaces = (title, yes, start, text) => ask({
    title, yes, text, start: { places: start },
    fields: [{ k: "places", type: "pick", max: b.units, label: kind === "shared" ? tr(`Beds: up to ${b.units}`, `Lits : ${b.units} au plus`) : tr(`Rooms: up to ${b.units}`, `Chambres : ${b.units} au plus`), options: b.numbered.map((p) => [p.id, placeName(p.label, kind), [p.state === "TO_CLEAN" && tr("to clean", "à nettoyer"), p.note].filter(Boolean).join(", ")]) }],
  });
  const checkIn = async () => {
    const ready = b.numbered.filter((p) => p.state === "READY").slice(0, b.units).map((p) => p.id);
    const a = await askPlaces(tr("Check in", "Enregistrer l’arrivée"), tr("Check in", "Enregistrer l’arrivée"), ready, b.balance ? tr(`Left to pay: ${money(b.balance)}. You can record it afterwards.`, `Reste à payer : ${money(b.balance)}. Vous pourrez le noter ensuite.`) : "");
    if (a) act("checkin", a);
  };
  const movePlaces = async () => {
    const a = await askPlaces(tr("Where do they sleep?", "Où dorment-ils ?"), tr("Save", "Enregistrer"), b.places, tr("What they leave turns to “To clean”.", "Ce qu’ils quittent passe en « À nettoyer »."));
    if (a) act("places", a);
  };
  const contact = async () => {
    const a = await ask({ title: tr("Contact details", "Coordonnées"), yes: tr("Save", "Enregistrer"), start: { name: b.name, phone: b.phone, email: b.email, lang: b.lang, notes: b.notes }, fields: [{ k: "name", label: tr("Name", "Nom"), required: true }, { k: "phone", label: tr("Phone", "Téléphone") }, { k: "email", label: "E-mail" }, { k: "lang", label: tr("Guest’s language", "Langue du client"), type: "select", options: LANGUAGES }, { k: "notes", label: tr("Guest’s message", "Message du client"), type: "area" }] });
    if (a) act("contact", a);
  };
  const BUTTONS = {
    confirm: [b.status === "EXPIRED" ? tr("Confirm anyway", "Confirmer quand même") : tr("Confirm this request", "Confirmer la demande"), "main", confirm],
    checkin: [tr("Check in", "Enregistrer l’arrivée"), "main", checkIn],
    checkout: [tr("Check out", "Enregistrer le départ"), "main", checkOut],
    change: [tr("Change the stay", "Modifier le séjour"), "plain", () => setChanging(true)],
    noshow: [tr("Did not come", "Non présenté"), "plain", noShow],
    undo: [tr(`Take back “${statusName(b.status)}”`, `Revenir sur « ${statusName(b.status)} »`), "plain", () => act("undo")],
    reject: [tr("Decline", "Refuser"), "danger", reject],
    cancel: [tr("Cancel the booking", "Annuler la réservation"), "danger", cancel],
  };
  const info = [[tr("Arrival", "Arrivée"), shortDate(b.arrival, lang)], [tr("Departure", "Départ"), shortDate(b.departure, lang) + (b.left_on ? ` (${tr("left", "parti le")} ${shortDate(b.left_on, lang)})` : "")], [tr("Guests", "Personnes"), b.guests], [tr("Room", "Chambre"), `${nameOf(rooms.find((r) => r.id === b.room_id)?.name, lang)} × ${b.units}`], [kind === "shared" ? tr("Beds", "Lits") : tr("Number", "Numéro"), b.status === "CHECKED_IN" && <span key="n">{b.numbered.filter((p) => b.places.includes(p.id)).map((p) => p.label).join(", ") || tr("not given", "non donnés")} <button type="button" className="ms-2 font-normal underline" onClick={movePlaces}>{tr("Change", "Changer")}</button></span>], [tr("Profile", "Profil"), b.profile === "moroccan" ? tr("Moroccan: check ID", "Marocain : vérifier la pièce") : tr("International", "International")], [tr("Phone", "Téléphone"), b.phone && <a key="p" className="underline" href={`https://wa.me/${b.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{b.phone}</a>], ["E-mail", b.email && <a key="e" className="underline" href={"mailto:" + b.email}>{b.email}</a>], [tr("Language", "Langue"), b.lang.toUpperCase()], [tr("Guest’s message", "Message du client"), b.notes], [tr("Reason", "Raison"), b.close_reason]].filter(([, v]) => v);
  return (
    <Box className="mb-6 border-2 border-ink">
      <div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold">{b.name}</h2><Status value={b.status} /><span className="font-mono text-sm">{b.ref}</span><Btn tone="plain" className="ms-auto" onClick={close}>{tr("Close", "Fermer")}</Btn></div>
      {b.status === "REQUESTED" && <p className="mt-2 font-semibold">{b.can.includes("change") ? tr("Place held until", "Place gardée jusqu’au") + " " + new Date(b.hold_until).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : tr("The time to answer has passed: its place may be gone.", "Le délai de réponse est passé : sa place n’est peut-être plus libre.")}</p>}
      {b.doubts.length > 0 && <p className="mt-2 font-semibold text-clay">{tr("Another calendar shows a stay on these nights. Check it before you confirm.", "Un autre calendrier indique un séjour à ces dates. Vérifiez avant de confirmer.")}</p>}
      {b.late.map((f) => <p key={f.id} className="mt-2 font-semibold text-clay">{f.channel}: <LateCalendar feed={f} /></p>)}
      {b.can.length > 0 && !changing && <div className="mt-4 flex flex-wrap gap-2">{b.can.map((k) => { const [label, tone, go] = BUTTONS[k]; return <Btn key={k} tone={tone} disabled={busy} onClick={go}>{label}</Btn>; })}</div>}
      {!can("money") && b.paid > 0 && b.status === "CONFIRMED" && <p className="mt-3 text-sm">{tr("Money was received: only an administrator can cancel this stay.", "De l’argent a été reçu : seul un administrateur peut annuler ce séjour.")}</p>}
      {changing && <ChangeStay booking={b} rooms={rooms} onSaved={saved} close={() => setChanging(false)} />}
      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        <div><dl className="space-y-1.5">{info.map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-2"><dt className="text-ink/75">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl><p className="mt-2 flex flex-wrap gap-x-5 text-sm [&>button]:py-2"><button type="button" className="underline" onClick={contact}>{tr("Correct the contact details", "Corriger les coordonnées")}</button><button type="button" className="underline" onClick={() => open("guests", b.guest_id)}>{tr("Notes and other stays", "Notes et autres séjours")}</button></p></div>
        <div><ul className="space-y-1">{b.lines.map((l, i) => <li key={i} className="flex justify-between gap-4"><span>{l.type === "promo" ? l.code : nameOf(l.name, lang)}{l.days && <span className="block text-sm text-ink/75">{l.qty} × {l.days.map((d) => shortDate(d, lang)).join(", ")}</span>}</span><span className="whitespace-nowrap">{money(l.amount)}</span></li>)}</ul>
          <p className="mt-3 flex justify-between border-t border-ink/20 pt-2 font-bold"><span>Total</span>{money(b.total)}</p><p className="flex justify-between"><span>{tr("Received", "Reçu")}</span>{money(b.paid)}</p><p className="flex justify-between font-bold"><span>{tr("Left to pay", "Reste à payer")}</span>{money(b.balance)}</p>
          {b.status === "CONFIRMED" && b.deposit > b.paid && <p className="flex justify-between"><span>{tr("Deposit to ask for", "Acompte à demander")}</span>{money(b.deposit - b.paid)}</p>}
          {b.refund_due > 0 && <p className="mt-2 flex justify-between font-bold text-clay"><span>{tr("Refund to make", "Remboursement à faire")}</span>{money(b.refund_due)}</p>}</div>
        <div><label htmlFor="sn" className="text-sm font-semibold">{tr("Private note", "Note interne")}</label><textarea id="sn" rows="4" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== b.staff_note && act("note", { note })} className={inputClass} /></div>
      </div>
      <Payments booking={b} onSaved={saved} />
      <CheckinForm booking={b} />
      <History events={b.events} rooms={rooms} />
    </Box>
  );
}
