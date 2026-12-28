import { useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { formatDate, formatMetres, formatMoney } from "../lib/format.js";
import { verdictIndex } from "../lib/marine.js";
import { photo, site } from "../lib/site.js";
import { Link } from "../router.jsx";
import { Money, useLocal } from "../pages/parts.jsx";
import { CATEGORIES, MAX_GUESTS, MOMENTS } from "../../shared/stay.js";
import { daysOf, minNights, nightsOf, wavePath } from "./plan.js";
import TideCalendar from "./TideCalendar.jsx";

export function Stepper({ value, min = 1, max, onChange, labels, label, small }) {
  const size = small ? "h-9 w-9" : "h-11 w-11";
  const b = `grid ${size} place-items-center rounded-full border border-current transition-opacity disabled:opacity-30`;
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <button type="button" className={b} disabled={value <= min} aria-label={labels[0]} onClick={() => onChange(value - 1)}><Minus size={16} /></button>
      <output className={`min-w-7 text-center font-semibold ${small ? "" : "text-xl"}`}>{value}</output>
      <button type="button" className={b} disabled={value >= max} aria-label={labels[1]} onClick={() => onChange(value + 1)}><Plus size={16} /></button>
    </div>
  );
}

const Choice = ({ on, onClick, children, className = "" }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick}
    className={`border px-4 py-2.5 text-start font-semibold transition-colors ${on ? "border-ink bg-ink text-foam" : "border-ink/40 hover:border-ink"} ${className}`}>{children}</button>
);

/* ---------- 1. dates ---------- */

export function DatesStep({ plan, set, read, table, retry, waves, copy }) {
  const c = copy.dates;
  // A smaller or larger party changes which nights are free, so the stay is chosen again.
  const change = (x) => set({ ...x, departure: "", arrival: "" });
  return (
    <>
      <div className="mb-10 flex flex-wrap items-end gap-x-12 gap-y-6">
        <div><p className="mb-2 text-sm">{c.guests}</p><Stepper value={plan.guests} max={MAX_GUESTS} onChange={(guests) => change({ guests })} labels={[c.fewer, c.more]} label={c.guests} /></div>
        <div>
          <p id="who" className="mb-2 text-sm">{c.who}</p>
          <div role="radiogroup" aria-labelledby="who" className="flex flex-wrap gap-2">
            {["international", "moroccan"].map((p) => <Choice key={p} on={plan.profile === p} onClick={() => plan.profile !== p && change({ profile: p })}>{c[p]}</Choice>)}
          </div>
        </div>
        <p className="text-[15px] leading-snug"><strong>{fill(c.rule, { n: minNights(plan) })}</strong><br />{c.check}</p>
      </div>
      {plan.guests === MAX_GUESTS && <p className="mb-6"><Link to="groups" className="link font-semibold">{fill(c.many, { n: MAX_GUESTS })}</Link></p>}
      {table.status === "ready" ? <TideCalendar plan={plan} set={set} read={read} waves={waves} copy={copy} />
        : <p role="status" className="py-20 text-xl">{table.status === "error" ? <>{c.error} <button type="button" onClick={retry} className="link font-semibold">{copy.retry}</button></> : c.loading}</p>}
    </>
  );
}

/* ---------- 2. the door ---------- */

const Beds = ({ total, left, mine }) => (
  <div aria-hidden="true" className="flex flex-wrap gap-1.5">
    {Array.from({ length: Math.min(total, 24) }, (_, i) => {
      const taken = i < total - left;
      const yours = !taken && i < total - left + mine;
      return <svg key={i} viewBox="0 0 30 20" className={`h-5 w-[30px] ${taken ? "opacity-25" : ""}`}><path d="M2 2v16M2 13h26v5M28 13V9q0-3-3-3H12v7" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M12 13V6h13q3 0 3 3v4z" fill={yours ? "#f2703d" : "transparent"} /></svg>;
    })}
  </div>
);

export function BedStep({ plan, set, read, copy }) {
  const { lang } = useT();
  const local = useLocal();
  const b = copy.bed;
  const n = nightsOf(plan);
  return (
    <ul className="grid gap-x-10 gap-y-14 sm:grid-cols-2">
      {site.rooms.map((room) => {
        const left = read.left(room.id, plan.arrival, plan.departure);
        const need = read.need(room.id);
        const full = left < need;
        const on = plan.roomId === room.id && !full;
        return (
          <li key={room.id}>
            <button type="button" aria-pressed={on} disabled={full} onClick={() => set({ roomId: room.id })} data-open={on || undefined} data-full={full || undefined} className="door-card group block w-full text-start disabled:cursor-not-allowed">
              <span className={`arch relative mx-auto block aspect-[3/3.7] max-w-sm bg-ink [perspective:1100px] ${full ? "grayscale" : ""}`}>
                <img src={room.photos[0] || photo(room.kind === "shared" ? "s6" : "s2")} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <span className="door door-l" /><span className="door door-r" />
              </span>
              <span className="mt-6 flex items-start justify-between gap-4">
                <span className="display h-md">{local(room.name)}</span>
                <span className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink ${on ? "bg-ink text-sun" : ""}`}>{on && <Check size={18} strokeWidth={3} />}</span>
              </span>
              <span className="mt-2 block">{local(room.text)}</span>
              <span className="mt-4 flex flex-wrap items-center justify-between gap-3"><Beds total={room.units} left={left} mine={on ? need : 0} /><span className="font-semibold">{full ? b.full : left <= 3 ? fill(b.free, { n: left }) : ""}</span></span>
              {!full && <span className="mt-4 block text-lg"><Money value={read.stayPrice(room.id, plan.arrival, plan.departure)} className="display text-2xl" /> <span className="block text-base">{fill(b.stay, { n })}{room.kind === "private" && need > 1 && `, ${fill(b.units, { n: need, g: plan.guests })}`}</span></span>}
              <span className="sr-only">{on ? b.chosen : b.choose} {formatMoney(room.price, lang)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- 3. the days ---------- */

export function DaysStep({ plan, set, waves, copy, common }) {
  const { t, lang } = useT();
  const local = useLocal();
  const c = copy.days;
  const days = daysOf(plan);
  const [picked, setPicked] = useState(days[0]);
  const day = days.includes(picked) ? picked : days[0];
  const chosen = plan.days[day] || {};
  const wave = waves?.[day];
  const write = (next) => set({ days: { ...plan.days, [day]: next } });
  const change = (id, qty) => { const next = { ...chosen }; if (qty) next[id] = qty; else delete next[id]; write(next); };
  const name = (id) => local(site.activities.find((a) => a.id === Number(id))?.name);
  const order = (a) => CATEGORIES.indexOf(a.category);
  return (
    <>
      <div className="-mx-5 overflow-x-auto px-5 pb-3 md:mx-0 md:px-0">
        <ol className="flex min-w-full">
          {days.map((d, i) => {
            const on = d === day;
            const list = Object.keys(plan.days[d] || {});
            return (
              <li key={d} className="min-w-[104px] flex-1">
                <button type="button" aria-pressed={on} onClick={() => setPicked(d)} className={`relative isolate flex h-60 w-full flex-col overflow-hidden p-3 text-start transition-colors focus-visible:outline-offset-[-3px] ${on ? "bg-sun" : "bg-white/40 hover:bg-white/75"}`}>
                  <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className={`absolute inset-x-0 bottom-0 -z-10 h-[62%] w-full rtl:-scale-x-100 ${on ? "fill-petrol" : "fill-glass/45"}`}><path d={wavePath(d, waves)} /></svg>
                  <span className="text-sm">{formatDate(d, lang, { weekday: "short" })}</span>
                  <span className="display text-2xl">{formatDate(d, lang, { day: "numeric" })}</span>
                  <span className="text-xs">{i === 0 ? c.arrive : i === days.length - 1 ? c.leave : waves?.[d] !== undefined ? <bdi>{formatMetres(waves[d], lang)}</bdi> : " "}</span>
                  <span className={`-mx-3 -mb-3 mt-auto space-y-1 px-3 pb-3 text-xs font-semibold leading-tight ${on ? "bg-petrol pt-2 text-foam" : ""}`}>{list.slice(0, 3).map((id) => <span key={id} className="block">{name(id)}</span>)}{list.length > 3 && <span>+{list.length - 3}</span>}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div key={day} className="step-in mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h3 className="display h-md first-letter:uppercase">{formatDate(day, lang, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <div className="flex gap-6 text-[15px] font-semibold">
            {Object.keys(chosen).length > 0 && <>
              <button type="button" className="link" onClick={() => set({ days: Object.fromEntries(days.map((d) => [d, { ...chosen }])) })}>{c.all}</button>
              <button type="button" className="link" onClick={() => write({})}>{c.clear}</button>
            </>}
          </div>
        </div>
        {wave !== undefined && <p className="mt-2 text-lg">{c.waves} <bdi className="font-semibold">{formatMetres(wave, lang)}</bdi>. {t.report.verdict[verdictIndex(wave)]}</p>}
        <div className="mt-7 grid gap-x-8 gap-y-9 lg:grid-cols-3">
          {MOMENTS.map((m) => (
            <section key={m}>
              <h4 className="border-b border-ink/40 pb-2 text-lg font-semibold">{common.moments[m]}</h4>
              <ul>
                {site.activities.filter((a) => a.moment === m).sort((a, b) => order(a) - order(b)).map((a) => {
                  const qty = chosen[a.id] || 0;
                  return (
                    <li key={a.id} className={`-mx-3 px-3 transition-colors ${qty ? "bg-ink text-foam" : ""}`}>
                      <button type="button" aria-pressed={qty > 0} onClick={() => change(a.id, qty ? 0 : a.unit === "person" ? plan.guests : 1)} className="flex w-full items-start justify-between gap-3 py-3 text-start">
                        <span><span className="font-semibold">{local(a.name)}</span><span className="block text-sm opacity-90"><bdi>{formatMoney(a.price, lang)}</bdi> {common[a.unit]}</span></span>
                        <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-current ${qty ? "bg-sun text-ink" : ""}`}>{qty ? <Check size={15} strokeWidth={3} /> : <Plus size={15} />}</span>
                      </button>
                      {qty > 0 && <div className="pb-3"><Stepper small value={qty} max={plan.guests} onChange={(q) => change(a.id, q)} labels={[c.fewer, c.more]} label={local(a.name)} /></div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

/* ---------- 4. you ---------- */

export function YouStep({ plan, set, quote, errors, terms, setTerms, copy }) {
  const { lang } = useT();
  const y = copy.you;
  const [code, setCode] = useState(plan.promo);
  const input = (name, props) => (
    <div className={props.wide ? "sm:col-span-2" : ""}>
      <label htmlFor={"b-" + name} className="text-sm">{y[name]}</label>
      {props.rows
        ? <textarea id={"b-" + name} name={name} rows={props.rows} maxLength="1500" value={plan[name]} onChange={(e) => set({ [name]: e.target.value })} className="field-ink resize-none" />
        : <input id={"b-" + name} name={name} type={props.type || "text"} autoComplete={props.auto} required value={plan[name]} onChange={(e) => set({ [name]: e.target.value })} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? "be-" + name : undefined} className="field-ink" />}
      {errors[name] && <p id={"be-" + name} className="mt-1.5 text-sm font-semibold text-clay">{errors[name]}</p>}
    </div>
  );
  return (
    <>
      <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
        {input("name", { auto: "name", wide: true })}
        {input("email", { type: "email", auto: "email" })}
        {input("phone", { type: "tel", auto: "tel" })}
        {input("notes", { rows: 3, wide: true })}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute h-0 w-0 opacity-0" />
      </div>

      {site.payment === "request" ? <p className="mt-10 max-w-2xl text-lg">{fill(y.request, { h: site.rules.requestHours })}</p> : quote && (
        <div className="mt-10 max-w-3xl">
          <p id="pay-now" className="mb-3 text-lg font-semibold">{y.pay}</p>
          <div role="radiogroup" aria-labelledby="pay-now" className="grid gap-3 sm:grid-cols-2">
            {[["deposit", quote.deposit, fill(y.rest, { x: formatMoney(quote.total - quote.deposit, lang) })], ["full", quote.total, y.nothing]].map(([k, amount, note]) => (
              <Choice key={k} on={plan.pay === k} onClick={() => set({ pay: k })} className="!p-5"><span className="block">{y[k]}</span><Money value={amount} className="display mt-1 block text-2xl" /><span className="mt-1 block text-sm font-normal">{note}</span></Choice>
            ))}
          </div>
          {site.payment === "cmi" && <p className="mt-3 text-sm">{y.secure}</p>}
        </div>
      )}

      {site.hasPromos && (
        <div className="mt-8 max-w-sm">
          <label htmlFor="b-promo" className="text-sm">{y.promo}</label>
          <div className="flex items-end gap-4">
            <input id="b-promo" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); set({ promo: code.trim() }); } }} className="field-ink" />
            <button type="button" onClick={() => set({ promo: code.trim() })} className="link shrink-0 py-3 font-semibold">{y.apply}</button>
          </div>
          <p role="status" className="mt-1.5 text-sm font-semibold">{plan.promo && (quote?.promoError ? y.promoBad : quote?.promo && y.promoOk)}</p>
        </div>
      )}

      <label className="mt-9 flex max-w-2xl cursor-pointer items-start gap-3">
        <input type="checkbox" name="terms" checked={terms} onChange={(e) => setTerms(e.target.checked)} aria-invalid={Boolean(errors.terms)} className="mt-1 h-5 w-5 shrink-0 accent-ink" />
        <span>{y.terms[0]} <a href={`/${lang}/terms`} target="_blank" rel="noreferrer" className="link font-semibold">{y.terms[1]}</a> {y.terms[2]} <a href={`/${lang}/cancellation`} target="_blank" rel="noreferrer" className="link font-semibold">{y.terms[3]}</a>.
          {errors.terms && <span className="mt-1 block text-sm font-semibold text-clay">{errors.terms}</span>}</span>
      </label>
    </>
  );
}
