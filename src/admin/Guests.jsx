import { useEffect, useState } from "react";
import { Box, Btn, call, Empty, Head, inputClass, money, nameOf, Pager, shortDate, Status, useAdmin, useCan, useLoad, useSettled, useTr } from "./kit.jsx";

const fullDate = (d, lang) => `${shortDate(d, lang)} ${d.slice(0, 4)}`;

/** One person and every stay they booked. */
function Card({ id, close, onChange }) {
  const tr = useTr();
  const { lang, say, ask, open } = useAdmin();
  const mayErase = useCan()("identity");
  const [g, , setG] = useLoad("/guests/" + id);
  const [rooms] = useLoad("/rooms");
  const [note, setNote] = useState("");
  useEffect(() => { if (g) setNote(g.note); }, [g?.id]);
  if (!g || !rooms) return null;
  const save = () => note !== g.note && call(`/guests/${g.id}/note`, "POST", { note }).then((x) => { setG(x); onChange(); say(tr("Saved", "Enregistré"), true); }, say);
  const erase = async () => {
    const yes = await ask({
      title: tr(`Erase ${g.name}’s details for good?`, `Effacer définitivement les données de ${g.name} ?`), yes: tr("Erase", "Effacer"), danger: true,
      text: tr("Name, e-mail, phone, notes, messages and identity details disappear. Dates and amounts stay, for the accounts. Reasons the team wrote in the history of a booking also stay. Nobody can undo this.", "Le nom, l’e-mail, le téléphone, les notes, les messages et les pièces d’identité disparaissent. Les dates et les montants restent, pour la comptabilité. Les raisons écrites par l’équipe dans l’historique d’une réservation restent aussi. Personne ne pourra revenir en arrière."),
    });
    if (yes) call(`/guests/${g.id}/erase`, "POST", {}).then(() => { say(tr("Erased", "Effacé"), true); onChange(); close(); }, say);
  };
  return (
    <Box className="border-2 border-ink">
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-xl font-bold">{g.name}</h1><Btn tone="plain" className="ms-auto" onClick={close}>{tr("All guests", "Tous les clients")}</Btn></div>
      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        <div>
          <p>{g.phone ? <a className="font-semibold underline" href={`https://wa.me/${g.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{g.phone}</a> : tr("No phone number", "Pas de téléphone")}</p>
          <p className="mt-1 break-words">{g.email ? <a className="font-semibold underline" href={"mailto:" + g.email}>{g.email}</a> : tr("No e-mail address", "Pas d’adresse e-mail")}</p>
          <p className="mt-3 text-sm text-ink/75">{tr("To correct them, open the latest booking.", "Pour les corriger, ouvrez la dernière réservation.")}</p>
        </div>
        <div><label htmlFor="gn" className="text-sm font-semibold">{tr("Note about this guest (only the team sees it)", "Note sur ce client (visible par l’équipe seulement)")}</label><textarea id="gn" rows="4" value={note} onChange={(e) => setNote(e.target.value)} onBlur={save} className={inputClass} /></div>
      </div>
      <h2 className="mb-1 mt-8 border-t border-ink/20 pt-5 text-lg font-bold">{tr("Bookings", "Réservations")} ({g.bookings.length})</h2>
      <ul className="divide-y divide-ink/10">{g.bookings.map((b) => (
        <li key={b.id}><button type="button" onClick={() => open("bookings", b.id)} className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 py-3 text-start hover:underline">
          <strong className="min-w-52">{shortDate(b.arrival, lang)} – {fullDate(b.departure, lang)}</strong><span className="min-w-40">{nameOf(rooms.find((r) => r.id === b.room_id)?.name, lang)} × {b.units}</span><Status value={b.status} /><span className="ms-auto">{money(b.total)}</span>
        </button></li>
      ))}</ul>
      {mayErase && <p className="mt-8 border-t border-ink/20 pt-5"><Btn tone="danger" onClick={erase}>{tr("Erase this guest’s details", "Effacer les données de ce client")}</Btn></p>}
    </Box>
  );
}

export default function Guests({ focus }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const [open, setOpen] = useState(focus);
  const [typed, setTyped] = useState("");
  const [page, setPage] = useState(1);
  const q = useSettled(typed);
  const [list, reload] = useLoad("/guests?" + new URLSearchParams({ q, page }));
  if (open) return <Card key={open} id={open} close={() => setOpen(null)} onChange={reload} />;
  return (
    <>
      <Head title={tr("Guests", "Clients")} />
      <input type="search" aria-label={tr("Search", "Rechercher")} placeholder={tr("Name, e-mail, phone", "Nom, e-mail, téléphone")} value={typed} onChange={(e) => { setTyped(e.target.value); setPage(1); }} className={inputClass + " mb-4 sm:!w-96"} />
      {list && !list.rows.length && <Empty>{q ? tr("No guest matches.", "Aucun client ne correspond.") : tr("Guests appear here with their first booking.", "Les clients apparaissent ici dès leur première réservation.")}</Empty>}
      {list?.rows.length > 0 && <ul className="divide-y divide-ink/15 rounded bg-white">{list.rows.map((g) => (
        <li key={g.id}><button type="button" onClick={() => { setOpen(g.id); window.scrollTo(0, 0); }} className="grid w-full gap-x-6 gap-y-0.5 px-5 py-3.5 text-start hover:bg-sun/25 md:grid-cols-[1.2fr_1.7fr_1fr_.9fr]">
          <strong>{g.name}{g.noted > 0 && <span className="ms-2 rounded bg-sun px-1.5 py-0.5 text-xs">{tr("note", "note")}</span>}</strong><span className="break-words">{[g.phone, g.email].filter(Boolean).join(", ")}</span>
          <span>{tr(`${g.stays} stay(s)`, `${g.stays} séjour(s)`)}{g.bookings > g.stays && <span className="text-ink/75"> / {tr(`${g.bookings} booking(s)`, `${g.bookings} demande(s)`)}</span>}</span><span className="text-ink/75">{tr("latest:", "dernière :")} {fullDate(g.latest, lang)}</span>
        </button></li>
      ))}</ul>}
      {list && <Pager {...list} onPage={setPage} />}
    </>
  );
}
