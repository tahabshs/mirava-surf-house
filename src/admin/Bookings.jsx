import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Btn, Empty, Head, inputClass, money, nameOf, Pager, PAYMENTS, PaymentStatus, shortDate, Status, STATUSES, useAdmin, useLoad, usePaymentName, useSettled, useStatusName, useTr } from "./kit.jsx";
import Stay, { NewBooking } from "./Stay.jsx";

const NO_FILTER = { q: "", status: "", payment: "", room: "", from: "", to: "" };
/** Names read best from A to Z; dates and amounts from the last or the largest. */
const FIRST_ORDER = { name: "asc" };

/** Every booking: search, filters, order and pages are done by the server. `focus` opens one booking, "new" or "owing". */
export default function Bookings({ focus }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const statusName = useStatusName();
  const paymentName = usePaymentName();
  const [filter, setFilter] = useState({ ...NO_FILTER, ...(focus === "owing" && { payment: "OWING" }) });
  const [view, setView] = useState({ sort: "arrival", order: "desc", page: 1 });
  const [open, setOpen] = useState(focus === "owing" ? null : focus);
  const q = useSettled(filter.q);
  const [list, reload] = useLoad("/bookings?" + new URLSearchParams({ ...filter, q, ...view }));
  const [rooms] = useLoad("/rooms");
  const room = useMemo(() => Object.fromEntries((rooms || []).map((r) => [r.id, nameOf(r.name, lang)])), [rooms, lang]);
  const [more, setMore] = useState(false); // on a phone, the filters stay folded
  const place = useRef(0); // where the list was before a booking was opened

  const show = (id) => { place.current = window.scrollY; setOpen(id); window.scrollTo(0, 0); };
  const close = () => { setOpen(null); requestAnimationFrame(() => window.scrollTo(0, place.current)); };
  const set = (k) => (e) => { const { value } = e.target; setFilter((x) => ({ ...x, [k]: value })); setView((x) => ({ ...x, page: 1 })); };
  const sortBy = (sort) => setView((x) => ({ sort, page: 1, order: x.sort !== sort ? FIRST_ORDER[sort] || "desc" : x.order === "asc" ? "desc" : "asc" }));

  if (open === "new") return <NewBooking close={close} onDone={(b) => { setOpen(b.id); reload(); }} />;
  if (open) return <Stay key={open} id={open} rooms={rooms || []} close={close} onChange={reload} />;

  const select = (k, label, options) => <select aria-label={label} value={filter[k]} onChange={set(k)} className={inputClass + " sm:!w-auto"}><option value="">{label}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  const date = (k, label) => <label className="flex items-center gap-2 text-sm font-semibold"><span className="w-6 sm:w-auto">{label}</span><input type="date" value={filter[k]} onChange={set(k)} className={inputClass} /></label>;
  const columns = [["name", tr("Guest", "Client")], ["arrival", tr("Stay", "Séjour")], [null, tr("Room", "Chambre")], [null, tr("Status", "Statut")], ["total", "Total"], ["balance", tr("Left to pay", "Reste à payer")]];
  const filtered = Object.values(filter).some(Boolean);
  const dates = (b) => `${shortDate(b.arrival, lang)} – ${shortDate(b.departure, lang)} ${b.departure.slice(0, 4)}`;
  return (
    <>
      <Head title={tr("Bookings", "Réservations")}><Btn onClick={() => show("new")}>{tr("New booking", "Nouvelle réservation")}</Btn></Head>
      <div className="mb-4 flex flex-wrap gap-2">
        <input type="search" aria-label={tr("Search", "Rechercher")} placeholder={tr("Name, reference, e-mail, phone", "Nom, référence, e-mail, téléphone")} value={filter.q} onChange={set("q")} className={inputClass + " min-w-0 !w-0 grow sm:min-w-72"} />
        <Btn tone="plain" className="sm:hidden" aria-expanded={more} onClick={() => setMore(!more)}>{tr("Filters", "Filtres")}</Btn>
        <div className={more ? "grid w-full gap-2 sm:contents" : "hidden sm:contents"}>
        {select("status", tr("All statuses", "Tous les statuts"), STATUSES.map((s) => [s, statusName(s)]))}
        {select("payment", tr("All payments", "Tous les paiements"), [["OWING", tr("Something left to pay", "Il reste à payer")], ...PAYMENTS.map((s) => [s, paymentName(s)])])}
        {select("room", tr("All rooms", "Toutes les chambres"), (rooms || []).map((r) => [r.id, nameOf(r.name, lang)]))}
        <div className="grid gap-2 sm:flex">{date("from", tr("From", "Du"))}{date("to", tr("To", "Au"))}</div>
        </div>
      </div>
      {list && <p role="status" className="mb-3 text-sm">{tr(`${list.total} booking(s)`, `${list.total} réservation(s)`)}{filtered && <button type="button" className="ms-3 underline" onClick={() => setFilter(NO_FILTER)}>{tr("Remove the filters", "Retirer les filtres")}</button>}</p>}
      {list && !list.rows.length && <Empty>{tr("No booking matches.", "Aucune réservation ne correspond.")}</Empty>}
      {list?.rows.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded bg-white md:block"><table className="w-full min-w-[820px] text-[15px]">
            <thead><tr className="border-b border-ink/20 text-start text-sm">{columns.map(([key, label], i) => (
              <th key={label} scope="col" aria-sort={key && view.sort === key ? (view.order === "asc" ? "ascending" : "descending") : undefined} className={`px-3 py-2.5 first:ps-5 last:pe-5 ${i > 3 ? "text-end" : "text-start"}`}>
                {key ? <button type="button" onClick={() => sortBy(key)} className="inline-flex items-center gap-1 font-bold hover:underline">{label}{view.sort === key && (view.order === "asc" ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />)}</button> : label}
              </th>
            ))}</tr></thead>
            <tbody>{list.rows.map((b) => (
              <tr key={b.id} className="border-t border-ink/10 first:border-0 hover:bg-sun/25">
                <td className="py-3 ps-5"><button type="button" className="text-start font-semibold underline" onClick={() => show(b.id)}>{b.name}</button><span className="block font-mono text-xs">{b.ref}</span></td>
                <td className="whitespace-nowrap px-3">{dates(b)}</td><td className="px-3">{room[b.room_id]} × {b.units}</td><td className="px-3"><Status value={b.status} /></td>
                <td className="whitespace-nowrap px-3 text-end">{money(b.total)}</td><td className="whitespace-nowrap pe-5 text-end">{b.balance > 0 ? money(b.balance) : "–"}<span className="mt-1 block"><PaymentStatus value={b.payment_status} /></span></td>
              </tr>
            ))}</tbody>
          </table></div>
          <div className="md:hidden">
            <label className="mb-3 flex items-center gap-2 text-sm font-semibold">{tr("Order", "Ordre")}
              <select value={`${view.sort} ${view.order}`} onChange={(e) => { const [sort, order] = e.target.value.split(" "); setView({ sort, order, page: 1 }); }} className={inputClass}>
                {[["arrival desc", tr("Latest arrival first", "Dernière arrivée d’abord")], ["arrival asc", tr("Earliest arrival first", "Première arrivée d’abord")], ["created desc", tr("Newest booking first", "Réservation la plus récente")], ["name asc", tr("Name", "Nom")], ["balance desc", tr("Largest amount left to pay", "Plus gros reste à payer")]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
            <ul className="divide-y divide-ink/15 rounded bg-white">{list.rows.map((b) => (
              <li key={b.id}><button type="button" onClick={() => show(b.id)} className="w-full px-4 py-3.5 text-start">
                <span className="flex items-start justify-between gap-3"><strong>{b.name}</strong><Status value={b.status} /></span>
                <span className="mt-1 block text-[15px]">{dates(b)}</span><span className="block text-sm text-ink/75">{room[b.room_id]} × {b.units}</span>
                <span className="mt-1.5 flex items-center justify-between gap-3"><span>{money(b.total)}</span><PaymentStatus value={b.payment_status} /></span>
              </button></li>
            ))}</ul>
          </div>
          <Pager {...list} onPage={(page) => { setView((x) => ({ ...x, page })); window.scrollTo(0, 0); }} />
        </>
      )}
    </>
  );
}
