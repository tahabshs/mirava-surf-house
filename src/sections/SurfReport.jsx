import { useMemo, useState } from "react";
import { Navigation } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { verdictIndex } from "../lib/marine.js";
import { formatDay, formatNumber, formatWhen } from "../lib/format.js";
import { Lines } from "../components/ui.jsx";

const W = 1000;
const H = 300;
const RESTING = Array.from({ length: 49 }, (_, i) => ({ height: 0.55 + Math.sin(i * 0.5) * 0.06 }));

/** The forecast itself is the shoreline between this section and the next. */
function Forecast({ hours, index, onIndex, live }) {
  const { t, lang } = useT();
  const max = Math.max(1.6, ...hours.map((h) => h.height)) * 1.12;
  const x = (i) => (i / (hours.length - 1)) * W;
  const y = (v) => H - (v / max) * H;
  // The API rounds to 2 cm, which draws as stair-steps; a short moving average restores the curve.
  const line = useMemo(() => hours.map((_, i) => {
    const near = hours.slice(Math.max(0, i - 3), i + 4);
    return near.reduce((sum, h) => sum + h.height, 0) / near.length;
  }), [hours]);
  const area = `M0 ${H}L${line.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}L${W} ${H}Z`;
  const days = live ? hours.map((h, i) => ({ ...h, i })).filter((h) => h.time.endsWith("T00:00")) : [];
  const pct = (i) => `${(i / (hours.length - 1)) * 100}%`;
  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    onIndex(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (hours.length - 1)));
  };
  return (
    <div dir="ltr" className="relative -mb-0.5 h-[34vh] min-h-[220px] w-full">
      <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`absolute inset-0 h-full w-full ${live ? "" : "animate-pulse"}`}>
        <path d={area} className="fill-ink" />
      </svg>
      {live && (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-4 text-sm text-foam/80">
            {days.map((d) => <span key={d.time} className="absolute bottom-0 border-s border-foam/35 ps-2" style={{ left: pct(d.i) }}>{formatDay(d.time, lang)}</span>)}
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 w-px bg-sun" style={{ left: `clamp(12px, ${pct(index)}, calc(100% - 12px))`, top: `${(y(line[index]) / H) * 100}%` }}>
            <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-ember ring-[3px] ring-foam" />
          </div>
          <input type="range" min="0" max={hours.length - 1} value={index} onChange={(e) => onIndex(+e.target.value)}
            onPointerMove={(e) => e.pointerType === "mouse" && point(e)} onPointerLeave={(e) => e.pointerType === "mouse" && onIndex(0)}
            aria-label={t.report.slider}
            aria-valuetext={`${formatWhen(hours[index].time, lang)}, ${formatNumber(hours[index].height, lang, 1)} m`}
            className="scrub absolute inset-0 h-full w-full" />
          <table className="sr-only">
            <caption>{t.report.table}</caption>
            <thead><tr><th>{t.report.when}</th><th>{t.report.height}</th></tr></thead>
            <tbody>{hours.filter((_, i) => i % 6 === 0).map((h) => <tr key={h.time}><td>{formatWhen(h.time, lang)}</td><td>{formatNumber(h.height, lang, 1)} m</td></tr>)}</tbody>
          </table>
        </>
      )}
    </div>
  );
}

const Fact = ({ label, children }) => (
  <div>
    <dt className="text-sm text-ink/75">{label}</dt>
    <dd className="mt-0.5 flex items-center gap-2 text-xl font-semibold">{children}</dd>
  </div>
);

export default function SurfReport({ surf }) {
  const { t, lang } = useT();
  const r = t.report;
  const [index, setIndex] = useState(0);
  const { status, report, retry } = surf;

  // start at the current hour: index 0 is always "now"
  const hours = useMemo(() => {
    if (!report) return null;
    const upcoming = report.hours.filter((h) => h.time > report.now.time);
    return [{ ...report.now }, ...upcoming];
  }, [report]);
  const at = hours?.[Math.min(index, hours.length - 1)];

  return (
    <section id="report" className="section text-ink">
      <div className="bg bg-foam" />
      <div className="content flex min-h-[100svh] flex-col justify-between pt-28">
        <div className="gutter">
          <Lines lines={[r.h]} className="h-md" />
          <div aria-live="polite" className="min-h-[46vh]">
            {status === "loading" && <p className="mt-10 text-lg">{r.loading}</p>}
            {status === "error" && (
              <div className="mt-10 max-w-md space-y-5">
                <p className="text-lg">{r.error}</p>
                <button type="button" onClick={retry} className="link font-semibold">{r.retry}</button>
              </div>
            )}
            {at && (
              <div className="mt-3 flex flex-col gap-x-16 gap-y-8 lg:flex-row lg:items-end">
                <p aria-hidden="true" dir="ltr" className="display whitespace-nowrap text-[clamp(7rem,25vw,25rem)] !leading-[.82] rtl:text-end">
                  {formatNumber(at.height, lang, 1)}<span className="text-[.3em]">m</span>
                </p>
                <div className="max-w-sm pb-3 lg:pb-8">
                  <p className="text-[15px] font-semibold text-glass">{index === 0 ? t.hero.now : <span className="first-letter:uppercase">{formatWhen(at.time, lang)}</span>}</p>
                  <p className="mt-1 text-2xl font-semibold leading-snug">{r.verdict[verdictIndex(at.height)]}</p>
                  <dl className="mt-7 grid grid-cols-2 gap-x-8 gap-y-4">
                    {at.period != null && <Fact label={r.period}>{formatNumber(at.period, lang)} {r.sec}</Fact>}
                    {at.from != null && <Fact label={r.from}>{r.dirs[Math.round(at.from / 45) % 8]}<Navigation aria-hidden="true" size={15} fill="currentColor" style={{ rotate: `${at.from + 135}deg` }} /></Fact>}
                    <Fact label={r.water}><span dir="ltr">{formatNumber(report.now.water, lang)} °C</span></Fact>
                    {report.now.wind != null && <Fact label={r.wind}><span dir="ltr">{formatNumber(report.now.wind, lang)} km/h</span></Fact>}
                  </dl>
                </div>
              </div>
            )}
          </div>
          <p className="mt-8 max-w-md text-sm text-ink/75">{r.note.split("Open-Meteo").flatMap((part, i) => (i ? [<a key={i} href="https://open-meteo.com" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>, part] : [part]))}</p>
        </div>
        <Forecast hours={hours || RESTING} live={Boolean(hours)} index={Math.min(index, (hours || RESTING).length - 1)} onIndex={setIndex} />
      </div>
    </section>
  );
}
