import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { comma, formatDate, formatMetres, formatMoney, formatNumber } from "../lib/format.js";
import { addDays, nightsBetween, todayHere } from "../../shared/stay.js";
import { Link } from "../router.jsx";
import { minNights, wavePath } from "./plan.js";

const monthStart = (d) => d.slice(0, 8) + "01";
const shift = (m, n) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 10); };
const weekday = (d) => (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday first
const AHEAD = 12; // months that can be booked

/** A month where every day holds water: its height is the swell we expect. Your stay becomes one long wave. */
export default function TideCalendar({ plan, set, read, waves, copy }) {
  const { lang } = useT();
  const c = copy.dates;
  const today = todayHere();
  const first = monthStart(today);
  const [month, setMonth] = useState(monthStart(plan.arrival || today));
  const [hover, setHover] = useState("");
  const [cursor, setCursor] = useState(plan.arrival || today);
  const box = useRef(null);
  const min = minNights(plan);
  const { arrival, departure } = plan;
  const choosing = arrival && !departure;
  const end = departure || (choosing && hover > arrival ? hover : "");

  const state = (d) => {
    if (d < today) return "past";
    if (choosing && d > arrival) {
      if (nightsBetween(arrival, d) < min) return "short";
      if (read.canLeave(arrival, d)) return "leave";
    }
    return read.canArrive(d) ? "arrive" : "full";
  };
  const pick = (d) => {
    const s = state(d);
    if (s === "leave") set({ departure: d });
    else if (s === "arrive") set({ arrival: d, departure: "" });
    setHover("");
  };
  const keys = (e) => {
    const side = document.documentElement.dir === "rtl" ? -1 : 1;
    const step = { ArrowRight: side, ArrowLeft: -side, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(cursor, step);
    if (next < today || next >= shift(first, AHEAD)) return;
    if (next < month || next >= shift(month, 2)) setMonth(monthStart(next));
    setCursor(next);
    if (choosing) setHover(next);
    requestAnimationFrame(() => box.current?.querySelector(`[data-day="${next}"]`)?.focus());
  };

  /** First day in a range on which this party can arrive. */
  const freeBetween = (from, to) => { for (let d = from; d < to; d = addDays(d, 1)) if (read.canArrive(d)) return d; return ""; };
  const shownUntil = shift(month, 2);
  const nothing = !arrival && !freeBetween(month < today ? today : month, shownUntil);
  const nextFree = nothing && freeBetween(shownUntil, shift(first, AHEAD));

  const cell = (d) => {
    const s = state(d);
    const inside = arrival && d >= arrival && end && d <= end;
    const mark = d === arrival || d === departure;
    const lit = inside || d === arrival;
    const wave = waves?.[d];
    const price = s === "arrive" || s === "leave" ? read.priceFrom(d) : Infinity;
    const note = { full: c.full, short: fill(c.tooShort, { n: min }) }[s];
    const label = [formatDate(d, lang, { weekday: "long", day: "numeric", month: "long" }), d === arrival && c.arrival, d === departure && c.departure, wave !== undefined && fill(c.waves, { h: formatMetres(wave, lang) }), price < Infinity && fill(c.fromPrice, { x: formatMoney(price, lang) }), note].filter(Boolean).join(comma(lang));
    return (
      <button key={d} type="button" data-day={d} tabIndex={d === cursor ? 0 : -1} aria-pressed={Boolean(lit)} aria-disabled={["past", "full", "short"].includes(s)}
        onClick={() => { setCursor(d); pick(d); }} onPointerEnter={() => choosing && setHover(s === "leave" ? d : "")} onFocus={() => setCursor(d)}
        className={`relative isolate flex aspect-[1/1.12] flex-col justify-between overflow-hidden p-1.5 text-start focus-visible:z-10 focus-visible:outline-offset-[-3px] sm:p-2 ${lit ? "bg-sun" : s === "past" ? "opacity-35" : "bg-white/40 hover:bg-white/80"} ${s === "full" || s === "short" ? "cursor-not-allowed" : ""}`}>
        {(lit || (wave !== undefined && s !== "past")) && (
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className={`absolute inset-0 -z-10 h-full w-full rtl:-scale-x-100 ${lit ? "water-in fill-petrol" : "fill-glass/30"}`}><path d={wavePath(d, waves)} /></svg>
        )}
        <span className="sr-only">{label}</span>
        <span aria-hidden="true" className={`text-[15px] leading-none sm:text-lg ${mark ? "font-extrabold" : "font-semibold"} ${s === "full" && !lit ? "line-through opacity-60" : ""}`}>{formatNumber(Number(d.slice(8)), lang)}</span>
        <span aria-hidden="true" className={`text-[11px] leading-tight sm:text-xs ${lit ? "font-semibold text-foam" : ""}`}>
          {mark ? <span className="block truncate">{d === arrival ? c.arrival : c.departure}</span>
            : s === "full" ? <span className="block truncate opacity-70">{c.full}</span>
            : price < Infinity && s !== "past" && !lit ? <bdi>{formatNumber(price, lang)}</bdi> : null}
        </span>
      </button>
    );
  };
  const table = (m) => {
    const week = addDays(today, -weekday(today)); // weeks that are over are left out
    const start = m < week ? week : m;
    const days = Array.from({ length: nightsBetween(start, shift(m, 1)) }, (_, i) => addDays(start, i));
    return (
      <div key={m} role="group" aria-label={formatDate(m, lang, { month: "long", year: "numeric" })}>
        <p className="display mb-4 text-2xl first-letter:uppercase">{formatDate(m, lang, { month: "long", year: "numeric" })}</p>
        <div className="grid grid-cols-7 gap-y-1">
          {Array.from({ length: 7 }, (_, i) => <span key={i} aria-hidden="true" className="pb-1 text-xs opacity-80">{formatDate(addDays("2024-01-01", i), lang, { weekday: "short" })}</span>)}
          {Array.from({ length: weekday(start) }, (_, i) => <span key={"b" + i} />)}
          {days.map(cell)}
        </div>
      </div>
    );
  };
  const arrow = "grid h-11 w-11 place-items-center rounded-full border border-ink/40 transition-colors hover:bg-ink hover:text-foam disabled:pointer-events-none disabled:opacity-25";
  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-4">
        <p role="status" className="text-lg font-semibold">
          {!arrival ? c.pickArrival : !departure ? c.pickDeparture : `${formatDate(arrival, lang)} – ${formatDate(departure, lang)}${comma(lang)}${fill(c.chosen, { n: nightsBetween(arrival, departure) })}`}
        </p>
        <div className="flex gap-2">
          <button type="button" className={arrow} aria-label={c.prev} disabled={month <= first} onClick={() => setMonth(shift(month, -1))}><ChevronLeft className="rtl:rotate-180" /></button>
          <button type="button" className={arrow} aria-label={c.nextMonth} disabled={month >= shift(first, AHEAD - 1)} onClick={() => setMonth(shift(month, 1))}><ChevronRight className="rtl:rotate-180" /></button>
        </div>
      </div>
      {nothing && (
        <p role="status" className="mb-6 bg-ink px-5 py-4 text-lg text-foam">
          {nextFree
            ? <>{c.noneHere} <button type="button" onClick={() => { setMonth(monthStart(nextFree)); setCursor(nextFree); }} className="link font-semibold text-sun">{fill(c.goFree, { date: formatDate(nextFree, lang, { day: "numeric", month: "long" }) })}</button></>
            : <>{month > first ? c.noneHere : c.noneYear} <Link to="info" className="link font-semibold text-sun">{copy.ask}</Link></>}
        </p>
      )}
      <div ref={box} onKeyDown={keys} onPointerLeave={() => setHover("")} className="grid gap-10 xl:grid-cols-2">
        {table(month)}
        {month < shift(first, AHEAD - 1) && table(shift(month, 1))}
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 bg-white/40"><path d="M0 12C5 12 7 7 12 7s7 6 12 6v11H0z" className="fill-glass/40" /></svg>{c.noForecast}</p>
    </div>
  );
}
