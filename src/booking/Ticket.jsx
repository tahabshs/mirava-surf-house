import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { comma, formatDate, formatEuro, formatMoney } from "../lib/format.js";
import { Logo } from "../components/Logo.jsx";
import { site } from "../lib/site.js";
import { useLocal } from "../pages/parts.jsx";
import { nightsBetween } from "../../shared/stay.js";

/** Leans toward the pointer like a card held in the hand. */
function useTilt() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const x = gsap.quickTo(el, "rotationX", { duration: 0.7, ease: "power3" });
    const y = gsap.quickTo(el, "rotationY", { duration: 0.7, ease: "power3" });
    const move = (e) => { const r = el.getBoundingClientRect(); y(((e.clientX - r.left) / r.width - 0.5) * 9); x((0.5 - (e.clientY - r.top) / r.height) * 7); };
    const leave = () => { x(0); y(0); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); gsap.killTweensOf(el); };
  }, []);
  return ref;
}

/** The stay as a boarding pass. It fills in as the guest chooses, and becomes the confirmation. */
export default function Ticket({ arrival, departure, guests, lines = [], total, copy, reference, children }) {
  const { lang } = useT();
  const local = useLocal();
  const s = copy.sum;
  const tilt = useTilt();
  const nights = arrival && departure ? nightsBetween(arrival, departure) : 0;
  const big = (d) => (
    <span className="block"><span className="display block text-[2.6rem] leading-none">{d ? formatDate(d, lang, { day: "numeric" }) : "–"}</span><span className="mt-1 block text-sm">{d ? `${formatDate(d, lang, { weekday: "short" })} ${formatDate(d, lang, { month: "short" })}` : " "}</span></span>
  );
  return (
    <div className="[perspective:1200px]">
      <div ref={tilt} className="print-plain text-foam">
        <div className="bg-ink px-6 pb-5 pt-6">
          <div className="flex items-center justify-between gap-4"><p className="font-semibold">{reference ? <bdi className="tracking-wide">{reference}</bdi> : s.title}</p>{site.property.logoMark && <Logo kind="mark" className="h-7 w-auto" />}</div>
          <div className="mt-6 grid grid-cols-[auto_1fr_auto] items-center gap-3">
            {big(arrival)}
            <svg aria-hidden="true" viewBox="0 0 100 24" className="w-full text-sun rtl:-scale-x-100"><path d="M2 14q8-12 16 0t16 0 16 0 16 0 16 0 16 0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            {big(departure)}
          </div>
          <p className="mt-4 text-[15px]">{nights ? `${nights === 1 ? s.night : fill(s.nights, { n: nights })}${comma(lang)}${guests === 1 ? s.guest : fill(s.guests, { n: guests })}` : s.empty}</p>
        </div>
        <div className="ticket-tear" />
        <div className="bg-ink px-6 pb-6 pt-2">
          <ul className="space-y-2.5 text-[15px]">
            {lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-4">
                <span>{l.type === "promo" ? <>{s.promo} <bdi>{l.code}</bdi></> : <>{local(l.name)}{(l.days || l.units > 1) && <> <bdi className="opacity-80">× {l.days ? l.qty * l.days.length : l.units}</bdi></>}</>}
                  {l.days && <span className="block text-sm opacity-80">{l.days.map((d) => formatDate(d, lang, { weekday: "short", day: "numeric" })).join(comma(lang))}</span>}</span>
                <bdi className="shrink-0">{formatMoney(l.amount, lang)}</bdi>
              </li>
            ))}
          </ul>
          {total !== undefined && <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-foam/30 pt-4"><span>{s.total}<span className="block text-xs opacity-80">{s.tax}</span></span><span className="text-end"><bdi className="display block whitespace-nowrap text-2xl">{formatMoney(total, lang)}</bdi>{site.rules.euroRate > 0 && <bdi className="text-sm opacity-80">≈ {formatEuro(total, site.rules.euroRate, lang)}</bdi>}</span></div>}
          {children}
        </div>
      </div>
    </div>
  );
}
