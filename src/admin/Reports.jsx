import { useState } from "react";
import { addDays, isDate, todayHere } from "../../shared/stay.js";
import { Box, DownloadLink, Head, inputClass, currency, money, nameOf, useAdmin, useLoad, useTr } from "./kit.jsx";
import { methodName } from "./Payments.jsx";

/** Checked with a palette validator: apart enough for colour-blind readers, and 3:1 on white. */
const SERIES = { value: "#00866F", received: "#D9531E" };

const firstOf = (d) => d.slice(0, 7) + "-01";
const lastOf = (d) => addDays(firstOf(addDays(firstOf(d), 32)), -1);
function periods() {
  const today = todayHere(), year = today.slice(0, 4), before = addDays(firstOf(today), -1);
  return {
    month: [firstOf(today), lastOf(today)], last: [firstOf(before), before],
    year: [`${year}-01-01`, `${year}-12-31`], lastYear: [`${year - 1}-01-01`, `${year - 1}-12-31`],
  };
}
const monthName = (m, lang, month = "long") => new Date(m + "-01T00:00:00Z").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month, year: month === "long" ? "numeric" : "2-digit", timeZone: "UTC" });

/** A round number just above the largest value, cut into four. */
function scale(max) {
  const step = 10 ** Math.floor(Math.log10(Math.max(4, max) / 4));
  const by = [1, 2, 2.5, 5, 10].map((n) => n * step).find((n) => n * 4 >= max);
  return [0, 1, 2, 3, 4].map((n) => n * by);
}

/** The two amounts side by side for each month, on one scale. The table below holds the same figures. */
function MonthChart({ months }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const [at, setAt] = useState(null);
  const names = { value: tr("Value of the stays", "Valeur des séjours"), received: tr("Money received", "Argent reçu") };
  const ticks = scale(Math.max(...months.flatMap((m) => [m.value, m.received])));
  const top = ticks.at(-1);
  const every = Math.ceil(months.length / 12);
  const m = months[at];
  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">{Object.entries(names).map(([k, n]) => <span key={k} className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: SERIES[k] }} />{n}</span>)}</figcaption>
      <div aria-hidden="true" className="relative ms-14 h-56" onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => <div key={t} className={`absolute inset-x-0 border-t ${t ? "border-ink/10" : "border-ink/40"}`} style={{ bottom: `${(t / top) * 100}%` }}><span className="absolute -start-14 w-12 -translate-y-1/2 text-end text-xs text-ink/75">{t.toLocaleString("fr-FR")}</span></div>)}
        <div className="absolute inset-0 flex">{months.map((x, i) => (
          <div key={x.month} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className={`flex h-full flex-1 items-end justify-center gap-[2px] ${at === i ? "bg-ink/5" : ""}`}>
            {Object.keys(names).map((k) => <div key={k} className="w-[38%] max-w-6 rounded-t" style={{ background: SERIES[k], height: `${(x[k] / top) * 100}%` }} />)}
          </div>
        ))}</div>
        {m && (
          <div className="pointer-events-none absolute top-0 z-10 w-60 rounded bg-ink px-3 py-2 text-sm text-white shadow-xl" style={{ left: `clamp(0px, calc(${((at + 0.5) / months.length) * 100}% - 7.5rem), calc(100% - 15rem))` }}>
            <strong className="block">{monthName(m.month, lang)}</strong>{Object.entries(names).map(([k, n]) => <span key={k} className="flex justify-between gap-3"><span>{n}</span><span className="whitespace-nowrap">{money(m[k])}</span></span>)}
          </div>
        )}
      </div>
      <div aria-hidden="true" className="ms-14 mt-1.5 flex text-center text-xs text-ink/75">{months.map((x, i) => <span key={x.month} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">{i % every === 0 && monthName(x.month, lang, "short")}</span>)}</div>
    </figure>
  );
}

function Figures({ head, rows, total }) {
  const cells = (r, Tag = "td") => r.map((x, i) => { const T = i ? Tag : "th"; return <T key={i} scope={i ? undefined : "row"} className={`whitespace-nowrap py-2 ${i ? "ps-5 text-end" : "pe-3 text-start font-semibold"}`}>{x}</T>; });
  return (
    <div className="overflow-x-auto"><table className="w-full text-[15px]">
      <thead><tr className="border-b border-ink/25 text-sm">{head.map((h, i) => <th key={h} scope="col" className={`pb-2 align-bottom ${i ? "ps-5 text-end" : "text-start"}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]} className="border-b border-ink/10">{cells(r)}</tr>)}</tbody>
      {total && <tfoot><tr className="font-bold">{cells(total)}</tr></tfoot>}
    </table></div>
  );
}

/** What the house sold and what it received, for any period. */
export default function Reports() {
  const tr = useTr();
  const { lang } = useAdmin();
  const [period, setPeriod] = useState(() => periods().month);
  const [typed, setTyped] = useState(period);
  const [r] = useLoad(`/report?from=${period[0]}&to=${period[1]}`);
  const choose = (p) => { setTyped(p); if (p.every(isDate) && p[0] <= p[1]) setPeriod(p); };
  const words = { month: tr("This month", "Ce mois-ci"), last: tr("Last month", "Mois dernier"), year: tr("This year", "Cette année"), lastYear: tr("Last year", "L’an dernier") };
  const query = `?from=${period[0]}&to=${period[1]}`;
  const share = (x) => (x.capacity ? `${Math.round(((x.nights + x.outside) / x.capacity) * 100)} %` : "–");
  const row = (x) => [x.stays, money(x.value), money(x.received), money(x.refunded), x.nights + x.outside, share(x)];
  const head = (first) => [first, tr("Stays", "Séjours"), tr("Value of the stays", "Valeur des séjours"), tr("Received", "Reçu"), tr("Given back", "Rendu"), tr("Nights sold", "Nuits vendues"), tr("Occupancy", "Occupation")];
  return (
    <>
      <Head title={tr("Reports", "Rapports")}><DownloadLink href={"bookings.csv" + query}>{tr("Bookings (Excel)", "Réservations (Excel)")}</DownloadLink><DownloadLink href={"payments.csv" + query}>{tr("Payments (Excel)", "Paiements (Excel)")}</DownloadLink></Head>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {Object.entries(periods()).map(([k, p]) => <button key={k} type="button" aria-pressed={p.join() === period.join()} onClick={() => choose(p)} className="rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{words[k]}</button>)}
        {[tr("From", "Du"), tr("to", "au")].map((label, i) => <label key={label} className="flex items-center gap-2 text-sm font-semibold">{label}<input type="date" value={typed[i]} onChange={(e) => choose(typed.map((d, j) => (j === i ? e.target.value : d)))} className={inputClass + " !w-40"} /></label>)}
      </div>
      {r && (
        <div className="space-y-5">
          <dl className="grid gap-px overflow-hidden rounded bg-foam/25 sm:grid-cols-2 xl:grid-cols-4">{[
            [tr("Value of the stays", "Valeur des séjours"), money(r.value), tr(`${r.stays} stay(s) arriving in this period, ${r.guests} guest(s)`, `${r.stays} séjour(s) arrivant dans la période, ${r.guests} client(s)`)],
            [tr("Money received", "Argent reçu"), money(r.received), r.refunded ? `${tr("Given back:", "Rendu :")} ${money(r.refunded)}` : tr("From the payments written down", "D’après les paiements notés")],
            [tr("Still to be paid for these stays", "Reste à payer sur ces séjours"), money(r.owed), ""],
            [tr("Occupancy", "Occupation"), share(r), tr(`${r.nights} nights sold here, ${r.outside} on Airbnb or Booking`, `${r.nights} nuits vendues ici, ${r.outside} sur Airbnb ou Booking`)],
          ].map(([k, v, more]) => <div key={k} className="bg-petrol px-5 py-4 text-white"><dt className="text-sm">{k}</dt><dd className="mt-1 text-3xl font-bold">{v}</dd><dd className="mt-1 text-sm">{more}</dd></div>)}</dl>
          {r.months.length > 1 && <Box title={tr(`Month by month, in ${currency()}`, `Mois par mois, en ${currency()}`)}><MonthChart months={r.months} /></Box>}
          {r.months.length > 1 && <Box title={tr("By month", "Par mois")}><Figures head={head(tr("Month", "Mois"))} rows={r.months.map((m) => [monthName(m.month, lang), ...row(m)])} total={["Total", ...row(r)]} /></Box>}
          <Box title={tr("By room", "Par chambre")}><Figures head={head(tr("Room", "Chambre"))} rows={r.rooms.map((x) => [nameOf(x.name, lang), ...row(x)])} total={["Total", ...row(r)]} /></Box>
          <Box title={tr("Payments received, by method", "Paiements reçus, par mode")}>{r.methods.length ? <Figures head={[tr("Method", "Mode"), currency()]} rows={r.methods.map((x) => [methodName(x.method, tr), money(x.amount)])} total={["Total", money(r.received - r.refunded)]} /> : <p className="text-ink/75">{tr("No payment in this period.", "Aucun paiement dans la période.")}</p>}</Box>
          <p className="max-w-3xl text-sm">{tr("Value: total price of the confirmed, current and finished stays that arrive in the period. Received: payments the team wrote down with a date in the period, whatever the dates of the stay. The two are never added together. Requests, cancellations and guests who did not come have no value here. Payments made on Airbnb or Booking are unknown to this site.", "Valeur : prix total des séjours confirmés, en cours et terminés qui arrivent dans la période. Reçu : paiements notés par l’équipe avec une date dans la période, quelles que soient les dates du séjour. Les deux ne s’additionnent jamais. Les demandes, les annulations et les clients non venus n’ont pas de valeur ici. Ce site ne connaît pas les paiements faits sur Airbnb ou Booking.")}</p>
        </div>
      )}
    </>
  );
}
