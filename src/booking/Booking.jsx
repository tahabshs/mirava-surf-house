import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, Printer } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { formatMoney } from "../lib/format.js";
import { api, site } from "../lib/site.js";
import { Link } from "../router.jsx";
import { Button } from "../components/ui.jsx";
import { BookButton } from "../pages/parts.jsx";
import Ticket from "./Ticket.jsx";

const EMPTY_GUEST = { name: "", birth: "", nationality: "", documentType: "", documentNumber: "", residence: "", from: "", to: "", entry: "" };
const AUTO = { name: "name", birth: "bday", residence: "country-name" };

/** Identity details Moroccan law asks for, filled in from home. */
function Checkin({ booking, send, copy }) {
  const c = copy.booking.checkin;
  const [guests, setGuests] = useState(() => Array.from({ length: booking.guests }, (_, i) => ({ ...EMPTY_GUEST, documentType: c.types[0], ...(i === 0 && { name: booking.name }) })));
  const [status, setStatus] = useState(booking.checkedIn ? "done" : "form");
  if (status === "done") return <p role="status" className="text-xl font-semibold">{c.done} <button type="button" onClick={() => setStatus("form")} className="link ms-3 text-base font-normal">{c.edit}</button></p>;
  const change = (i, k) => (e) => setGuests((g) => g.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  const submit = async (e) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) { setStatus("error"); e.currentTarget.querySelector(":invalid").focus(); return; }
    setStatus("sending");
    try { await send(guests); setStatus("done"); } catch { setStatus("failed"); }
  };
  return (
    <form onSubmit={submit} noValidate>
      <h2 className="display h-md">{c.h}</h2>
      <p className="mt-3 max-w-2xl text-lg">{fill(c.p, { days: site.rules.idRetentionDays })}</p>
      {guests.map((g, i) => (
        <details key={i} open={i === 0} className="mt-6 border-t border-ink/30 pt-4">
          <summary className="cursor-pointer py-1 text-lg font-semibold">{fill(c.guest, { n: i + 1 })}{g.name && `: ${g.name}`}</summary>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {Object.keys(EMPTY_GUEST).map((k) => (
              <div key={k}>
                <label htmlFor={`c-${i}-${k}`} className="text-sm">{c[k]}</label>
                {k === "documentType"
                  ? <select id={`c-${i}-${k}`} value={g[k]} onChange={change(i, k)} className="field-ink">{c.types.map((x) => <option key={x}>{x}</option>)}</select>
                  : <input id={`c-${i}-${k}`} type={k === "birth" ? "date" : "text"} value={g[k]} onChange={change(i, k)} required={["name", "birth", "nationality", "documentNumber"].includes(k)} autoComplete={i ? "off" : AUTO[k] || "off"} maxLength="120" className="field-ink" />}
              </div>
            ))}
          </div>
        </details>
      ))}
      <div className="mt-7 flex flex-wrap items-center gap-5">
        <Button as="button" tone="ink" type="submit" disabled={status === "sending"}>{c.send}</Button>
        <p role="alert" className="max-w-sm font-semibold text-clay">{status === "error" ? c.error : status === "failed" ? copy.book.errors.other : ""}</p>
      </div>
    </form>
  );
}

const query = () => { const q = new URLSearchParams(window.location.search); return { ref: q.get("ref") || "", key: q.get("key") || "" }; };

/** One guest's booking: where it stands, add to calendar, check in, cancel. Opened from the link in the e-mail. */
export default function Booking({ copy }) {
  const { lang, t } = useT();
  const b = copy.booking;
  const [{ ref, key }] = useState(query);
  const [state, setState] = useState({ status: "loading" });
  const [note, setNote] = useState("");
  const [why, setWhy] = useState("");
  const ask = useRef(null);
  const path = `/bookings/${encodeURIComponent(ref)}`;
  const load = useCallback(() => api(`${path}?key=${encodeURIComponent(key)}`).then((booking) => setState({ status: "ready", booking }), (error) => setState((s) => (s.booking ? s : { status: error.code === "not_found" ? "missing" : "error" }))), [path, key]);
  useEffect(() => { load(); }, [load]);

  const post = (action, body = {}) => api(`${path}/${action}`, { body: { key, ...body } });
  const cancel = async () => {
    ask.current.close();
    setNote("");
    try { setState({ status: "ready", booking: await post("cancel", { reason: why }) }); }
    catch (error) { setNote(copy.book.errors[error.code] || copy.book.errors.other); load(); }
  };

  if (state.status === "loading") return <p role="status" className="gutter min-h-[80svh] py-20 text-xl">{b.loading}</p>;
  if (!state.booking)
    return (
      <div className="gutter flex min-h-[70svh] flex-col justify-center py-20">
        <h1 className="display h-lg">{state.status === "missing" ? b.missing[0] : copy.book.errors.network}</h1>
        {state.status === "missing" ? <p className="mt-5 text-xl">{b.missing[1]} <Link to="info" className="link font-semibold">{copy.common.ask}</Link></p>
          : <p className="mt-6"><button type="button" className="link text-lg font-semibold" onClick={load}>{t.report.retry}</button></p>}
      </div>
    );

  const x = state.booking;
  const time = x.holdUntil && new Date(x.holdUntil).toLocaleString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" });
  const money = (n) => formatMoney(n, lang);
  const words = x.status.toLowerCase(); // the texts are filed under "confirmed", "requested"...
  const sure = x.status === "CONFIRMED";
  return (
    <div className="gutter grid gap-14 py-14 md:py-20 lg:grid-cols-[1fr_400px] lg:gap-20">
      <div>
        <h1 className="display h-xl max-w-[9em]">{b.h[words]}</h1>
        <p className="mt-6 max-w-xl text-xl leading-relaxed">{fill(b.p[sure && !x.emailed ? "link" : words], { email: x.email, time })}{x.refundDue > 0 && <span className="mt-3 block font-semibold">{fill(b.refundDue, { x: money(x.refundDue) })}</span>}</p>
        <p role="status" className="mt-4 min-h-6 max-w-xl font-semibold text-clay">{note}</p>

        {x.depositDue > 0 && (
          <section className="mt-2 max-w-xl bg-petrol p-7 text-foam">
            <h2 className="font-semibold">{b.deposit[0]}</h2>
            <p className="display mt-2 text-3xl text-sun"><bdi>{money(x.depositDue)}</bdi></p>
            <p className="mt-4 whitespace-pre-line leading-relaxed">{x.depositInfo || b.deposit[1]}</p>
          </section>
        )}

        {sure && (
          <div className="no-print mt-8 flex flex-wrap gap-x-8 gap-y-4 font-semibold">
            <a href={`/api${path}/calendar.ics?key=${encodeURIComponent(key)}`} className="flex items-center gap-2"><CalendarPlus size={20} /><span className="link">{b.calendar}</span></a>
            <button type="button" onClick={() => window.print()} className="flex items-center gap-2"><Printer size={20} /><span className="link">{b.print}</span></button>
          </div>
        )}
        {["CANCELLED", "REJECTED", "EXPIRED"].includes(x.status) && <BookButton className="mt-6">{b.again}</BookButton>}
        {sure && x.onlineCheckin && <div className="no-print mt-16"><Checkin booking={x} copy={copy} send={(guests) => post("checkin", { guests })} /></div>}
        {x.canCancel && (
          <div className="no-print mt-16 border-t border-ink/30 pt-6">
            <button type="button" className="link" onClick={() => ask.current.showModal()}>{b.cancel}</button>
            <dialog ref={ask} aria-label={b.cancel} className="max-w-lg bg-sand p-8 text-ink backdrop:bg-ink/80">
              <p className="text-xl leading-relaxed">{x.paid > 0 ? fill(b.cancelAsk, { x: money(x.refund.amount), n: x.refund.percent }) : b.cancelPlain}</p>
              <label htmlFor="cancel-why" className="mt-5 block text-sm">{b.cancelWhy}</label>
              <input id="cancel-why" maxLength="500" value={why} onChange={(e) => setWhy(e.target.value)} className="field-ink" />
              <div className="mt-7 flex flex-wrap items-center gap-6">
                <Button as="button" type="button" tone="ink" autoFocus onClick={() => ask.current.close()}>{b.cancelNo}</Button>
                <button type="button" className="link font-semibold text-clay" onClick={cancel}>{b.cancelYes}</button>
              </div>
            </dialog>
          </div>
        )}
      </div>
      <aside><div className="lg:sticky lg:top-28">
        <Ticket arrival={x.arrival} departure={x.departure} guests={x.guests} lines={x.lines} total={x.total} copy={copy.book} reference={x.ref}>
          {sure && <dl className="mt-3 space-y-1.5">{[[b.paid, x.paid], ...(x.depositDue ? [[b.deposit[0], x.depositDue]] : []), [b.balance, x.balance - x.depositDue]].map(([k, v], i, rows) => <div key={k} className={`flex justify-between gap-4 ${i === rows.length - 1 ? "font-semibold text-sun" : ""}`}><dt>{k}</dt><dd><bdi>{money(v)}</bdi></dd></div>)}</dl>}
        </Ticket>
      </div></aside>
    </div>
  );
}
