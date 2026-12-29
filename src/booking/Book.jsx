import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { fill } from "../i18n/usePages.js";
import { formatMoney } from "../lib/format.js";
import { useSurfReport } from "../lib/marine.js";
import { api, site } from "../lib/site.js";
import { Link, navigate } from "../router.jsx";
import { pathTo } from "../../shared/pages.js";
import { addDays, todayHere } from "../../shared/stay.js";
import BoardSvg from "../components/BoardSvg.jsx";
import { Button } from "../components/ui.jsx";
import { attemptFor, forgetPlan, loadPlan, nightsOf, reader, savePlan, toRequest } from "./plan.js";
import { BedStep, DatesStep, DaysStep, YouStep } from "./steps.jsx";
import Ticket from "./Ticket.jsx";

/** Progress: a board riding one long wave from "Dates" to "You". */
function ProgressWave({ step, reach, go, names, label }) {
  const at = (i) => 12 + (i * 76) / (names.length - 1); // % across
  const y = (x) => 46 + 15 * Math.sin((x / 100) * Math.PI * 4 + 0.6);
  const line = Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${(i / 60) * 1000} ${y((i / 60) * 100).toFixed(1)}`).join("");
  return (
    <nav aria-label={label} className="relative h-[104px] rtl:-scale-x-100">
      <svg aria-hidden="true" viewBox="0 0 1000 104" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><path d={line + "V104H0z"} className="fill-petrol" /></svg>
      <div aria-hidden="true" className="absolute top-0 h-11 w-0 transition-[left,transform] duration-1000 ease-swell" style={{ left: at(step) + "%", transform: `translateY(${y(at(step)) - 34}px)` }}>
        <div className="bob"><div className="h-24 -translate-x-6 -translate-y-6 rotate-[82deg]"><BoardSvg index={step % 3} /></div></div>
      </div>
      <ol>
        {names.map((n, i) => (
          <li key={n} className="absolute bottom-1.5 -translate-x-1/2 rtl:-scale-x-100" style={{ left: at(i) + "%" }}>
            <button type="button" disabled={i > reach} aria-current={i === step ? "step" : undefined} onClick={() => go(i)} className="px-2 py-1.5 text-[15px] text-foam enabled:hover:underline disabled:text-foam/65 aria-[current]:font-bold aria-[current]:text-sun">{n}</button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Closed({ copy, text }) {
  return (
    <div className="gutter flex min-h-[70svh] flex-col justify-center py-20">
      <h1 className="display h-lg max-w-[12em]">{text || copy.book.off[0]}</h1><p className="mt-5 text-xl">{copy.book.off[1]}</p>
      <p className="mt-8"><Link to="info" className="link text-lg font-semibold">{copy.common.ask}</Link></p>
    </div>
  );
}

const stepInUrl = () => Math.min(3, Math.max(0, Number(new URLSearchParams(window.location.search).get("step")) || 0));

function Flow({ copy: all }) {
  const { lang, t } = useT();
  const copy = useMemo(() => ({ ...all.book, retry: t.report.retry, ask: all.common.ask }), [all, t]);
  const [plan, setPlan] = useState(loadPlan);
  const [step, setStep] = useState(0);
  const [table, setTable] = useState({ status: "loading" });
  const [quote, setQuote] = useState(null);
  const [problem, setProblem] = useState("");
  const [noPrice, setNoPrice] = useState(false); // the price could not be fetched
  const [tries, setTries] = useState(0);
  const [errors, setErrors] = useState({});
  const [terms, setTerms] = useState(false);
  const [sending, setSending] = useState(false);
  const [details, setDetails] = useState(false);
  const heading = useRef(null);
  const form = useRef(null);
  const surf = useSurfReport();
  const waves = surf.report?.days;
  const set = useCallback((x) => { setPlan((p) => ({ ...p, ...x })); setErrors({}); setProblem(""); }, []);
  useEffect(() => savePlan(plan), [plan]);

  // Loaded again after someone else took a place. What is already on screen stays until the answer comes.
  const loadTable = useCallback(() => {
    setTable((old) => (old.data ? old : { status: "loading" }));
    const from = todayHere();
    return api(`/availability?from=${from}&to=${addDays(from, 398)}`).then((data) => setTable({ status: "ready", data }), () => setTable((old) => (old.data ? old : { status: "error" })));
  }, []);
  useEffect(() => { loadTable(); }, [loadTable]);
  const read = useMemo(() => reader(table.data, plan), [table, plan]);

  // A room that is full on the chosen dates cannot stay chosen.
  const datesReady = table.status === "ready" && nightsOf(plan) > 0;
  const roomReady = datesReady && plan.roomId > 0 && read.roomsFor(plan.arrival, plan.departure).includes(plan.roomId);
  const reach = !datesReady ? 0 : !roomReady ? 1 : 3;

  const explain = useCallback((error) => fill(copy.errors[error.code] || copy.errors.other, error.data || {}), [copy]);
  const request = JSON.stringify(toRequest(plan));
  useEffect(() => {
    setNoPrice(false);
    if (!roomReady) { setQuote(null); return; }
    const stop = new AbortController();
    const timer = setTimeout(() => {
      api("/quote", { body: JSON.parse(request), signal: stop.signal }).then(setQuote, (error) => {
        if (stop.signal.aborted) return;
        setQuote(null);
        setProblem(explain(error));
        setNoPrice(true);
        if (["unavailable", "room"].includes(error.code)) loadTable();
      });
    }, 120);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [request, roomReady, tries, explain, loadTable]);

  const show = useCallback((i) => {
    setStep(i);
    setDetails(false);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }, []);
  const go = useCallback((i) => {
    if (i === step) return;
    history.pushState(null, "", `${window.location.pathname}?step=${i}`);
    setProblem("");
    show(i);
  }, [step, show]);
  // Browser back and forward move between steps; a reload returns to the step in the address.
  const reachNow = useRef(0);
  reachNow.current = reach;
  useEffect(() => {
    const on = () => { if (/\/book$/.test(window.location.pathname)) show(Math.min(reachNow.current, stepInUrl())); };
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, [show]);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || table.status !== "ready") return;
    restored.current = true;
    setStep(Math.min(reach, stepInUrl()));
  }, [table, reach]);
  useEffect(() => { if (restored.current && step > reach && !sending && table.status === "ready") show(reach); }, [step, reach, sending, table, show]);

  const submit = async () => {
    const e = copy.errors;
    const found = {
      ...(plan.name.trim().length < 2 && { name: e.name }),
      ...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(plan.email.trim()) && { email: e.email }),
      ...(plan.phone.replace(/\D/g, "").length < 6 && { phone: e.phone }),
      ...(!terms && { terms: e.terms }),
    };
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { form.current.elements[first].focus(); return; }
    setSending(true);
    setProblem("");
    try {
      const body = { ...toRequest(plan), name: plan.name, email: plan.email, phone: plan.phone, notes: plan.notes, terms, lang, expected: quote.total, website: form.current.elements.website.value };
      const { ref, key } = await api("/bookings", { body: { ...body, attempt: attemptFor(body) } });
      forgetPlan();
      navigate(`${pathTo(lang, "booking")}?ref=${ref}&key=${key}`, { replace: true });
    } catch (error) {
      setSending(false);
      if (copy.errors[error.code] && ["name", "email", "phone", "terms"].includes(error.code)) setErrors({ [error.code]: copy.errors[error.code] });
      else setProblem(explain(error));
      if (["unavailable", "room"].includes(error.code)) loadTable();
      if (error.code === "price_changed") api("/quote", { body: toRequest(plan) }).then(setQuote, () => {});
    }
  };
  /** Says what is still missing, and goes to the place where it can be chosen. */
  const point = (text, target) => {
    setProblem(text);
    const el = form.current.querySelector(target);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center" });
  };
  const next = (e) => {
    e.preventDefault();
    if (step === 3) submit();
    else if (step < reach) go(step + 1);
    else if (step === 0) point(plan.arrival ? copy.dates.pickDeparture : copy.dates.pickArrival, '[data-day][tabindex="0"]');
    else point(copy.errors.room, ".door-card:enabled");
  };

  const waiting = step === 3 ? !quote || sending : table.status !== "ready";
  const empty = datesReady && !Object.values(plan.days).some((d) => Object.keys(d).length);
  const props = { plan, set, read, copy };
  const ticket = (
    <Ticket arrival={plan.arrival} departure={plan.departure} guests={plan.guests} lines={roomReady ? quote?.lines : []} total={roomReady ? quote?.total : undefined} copy={copy} />
  );
  return (
    <form ref={form} onSubmit={next} noValidate>
      <h1 className="sr-only">{copy.title}</h1>
      <ProgressWave step={step} reach={reach} go={go} names={copy.steps} label={copy.title} />
      <div className="gutter grid gap-12 pb-16 pt-12 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-16 md:pt-16">
        <div key={step} className="step-in min-w-0">
          <h2 ref={heading} tabIndex={-1} className="display h-lg max-w-[14em] outline-none">{[copy.dates.h, copy.bed.h, copy.days.h, copy.you.h][step]}</h2>
          <div className="mb-10 mt-4 max-w-xl text-lg">{[["off", "error"].includes(surf.status) ? copy.dates.calm : copy.dates.p, "", copy.days.p, ""][step]}</div>
          {step === 0 && <DatesStep {...props} say={setProblem} table={table} retry={loadTable} waves={waves} />}
          {step === 1 && datesReady && <BedStep {...props} back={() => go(0)} />}
          {step === 2 && roomReady && <DaysStep {...props} waves={waves} common={all.common} />}
          {step === 3 && <YouStep {...props} quote={quote} errors={errors} terms={terms} setTerms={(v) => { setTerms(v); setErrors((x) => ({ ...x, terms: undefined })); }}><div className="mt-10 max-w-md lg:hidden">{ticket}</div></YouStep>}
        </div>
        <aside className="hidden lg:block"><div className="sticky top-28">{ticket}</div></aside>
      </div>
      <div className="sticky bottom-0 z-30 bg-petrol text-foam">
        {details && <div id="stay-details" className="max-h-[60svh] overflow-y-auto border-b border-foam/25 lg:hidden">{ticket}</div>}
        <p role="alert" className={problem ? "gutter bg-ember py-2.5 font-semibold text-ink" : "sr-only"}>{problem}{problem && noPrice && roomReady && <> <button type="button" className="link" onClick={() => { setProblem(""); setTries(tries + 1); }}>{copy.retry}</button></>}</p>
        <div className="gutter flex min-h-[76px] items-center justify-between gap-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-5">
            {step > 0 && <button type="button" onClick={() => go(step - 1)} className="flex items-center gap-2 py-2 font-semibold"><ArrowLeft size={18} className="rtl:rotate-180" /><span className="max-sm:sr-only">{copy.back}</span></button>}
            {quote && roomReady && (step === 3 ? <bdi className="display whitespace-nowrap text-xl max-sm:hidden">{formatMoney(quote.total, lang)}</bdi> : (
              <button type="button" onClick={() => setDetails(!details)} aria-expanded={details} aria-controls="stay-details" className="text-start lg:pointer-events-none">
                <bdi className="display block text-xl">{formatMoney(quote.total, lang)}</bdi><span className="text-xs underline lg:hidden">{details ? copy.sum.hide : copy.sum.see}</span>
              </button>
            ))}
          </div>
          <Button as="button" type="submit" disabled={waiting} className="!px-6 !py-3.5 disabled:opacity-45">
            {step === 3 ? (sending ? copy.you.sending : copy.you.submitRequest) : step === 2 && empty ? <><span className="sm:hidden">{copy.next}</span><span className="max-sm:hidden">{copy.days.skip}</span></> : copy.next}<ArrowRight size={18} className="shrink-0 rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function Book({ copy }) {
  if (!site.online) return <Closed copy={copy} />;
  if (!site.rooms.length) return <Closed copy={copy} text={copy.book.noRooms} />;
  return <Flow copy={copy} />;
}
