import { useEffect, useRef, useState } from "react";
import { MoveHorizontal } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { go, sceneTimeline, scrollToY, useImmersive, useScene, yAt } from "../lib/motion.js";
import { smooth, span } from "../lib/math.js";
import { stage } from "../lib/stage.js";
import BoardSvg from "../components/BoardSvg.jsx";

// background / text / rule colour per board, chosen so each board stands off its backdrop
const TONES = [
  { "--bg": "#ffb071", "--fg": "#04222b" },
  { "--bg": "#17695f", "--fg": "#e8f2ee" },
  { "--bg": "#063b47", "--fg": "#e8f2ee" },
];
const STOPS = [0.08, 0.5, 0.92];

/** Holds on each board, then morphs quickly to the next. */
const shapeFor = (p) => smooth(span(p, 0.2, 0.4)) + smooth(span(p, 0.6, 0.8));

function StaticBoards({ b }) {
  return (
    <section id="boards" className="gutter bg-petrol py-24 md:py-36">
      <h2 className="display h-lg max-w-4xl">{b.h}</h2>
      <div className="mt-16 grid gap-14 md:grid-cols-3">
        {b.list.map(([name, size, who, text], i) => (
          <article key={name}>
            <div className="flex h-80 items-end"><BoardSvg index={i} /></div>
            <h3 className="display h-md mt-6">{name} <span dir="ltr" className="text-sun">{size}</span></h3>
            <p className="mt-3 font-semibold">{who}</p>
            <p className="mt-1 max-w-sm text-foam/85">{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function Boards() {
  const { t } = useT();
  const b = t.boards;
  const immersive = useImmersive();
  const [active, setActive] = useState(0);
  const pad = useRef(null);

  const ref = useScene((el) => {
    sceneTimeline(el, (p) => {
      stage.shape = shapeFor(p);
      setActive(Math.round(stage.shape));
    }).set({}, {}, 1);
  });

  // drag anywhere in the scene to spin the board
  useEffect(() => {
    const el = pad.current;
    if (!el) return;
    let x = null;
    const down = (e) => { x = e.clientX; stage.dragging = true; el.setPointerCapture(e.pointerId); };
    const move = (e) => {
      if (x === null) return;
      const d = (e.clientX - x) * 0.012;
      x = e.clientX;
      stage.spin += d;
      stage.spinVelocity = d;
    };
    const up = () => { x = null; stage.dragging = false; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, up);
    return () => {
      up();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      for (const n of ["pointerup", "pointercancel"]) el.removeEventListener(n, up);
    };
  }, [immersive]);

  if (!immersive) return <StaticBoards b={b} />;

  const layer = (i) => `transition-[opacity,transform,visibility] duration-500 ease-swell [grid-area:1/1] ${i === active ? "" : `invisible opacity-0 ${i < active ? "-translate-y-8" : "translate-y-8"}`}`;
  return (
    <section id="boards" ref={ref} className="section h-[340vh] transition-colors duration-700" style={{ ...TONES[active], color: "var(--fg)" }}>
      <div className="bg transition-colors duration-700" style={{ background: "var(--bg)" }}>
        <svg aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-full -mb-px h-[7vw] max-h-32 w-full fill-[#ffb071]"><path d="M0 120V74C180 18 330 4 520 34s300 74 520 58 300-62 400-70v98z" /></svg>
      </div>
      <div className="scene">
        <div ref={pad} className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing" />
        <div className="gutter pointer-events-none relative grid h-full grid-rows-[auto_1fr_auto] pb-7 pt-24 md:pb-10 md:pt-28">
          <h2 className="display h-md max-w-[13em]">{b.h}</h2>

          <div className="grid grid-rows-[1fr_auto] items-end md:grid-cols-[1fr_30vw_1fr] md:grid-rows-none md:items-center">
            <div data-board-room className="my-2 self-stretch md:hidden" />
            <div className="hidden md:grid">
              {b.list.map(([name, size], i) => (
                <div key={name} className={layer(i)} aria-hidden={i !== active}>
                  <p className="display h-lg">{name}</p>
                  <p dir="ltr" className="display mt-2 text-[clamp(3rem,7vw,7.5rem)] opacity-90 rtl:text-end">{size}</p>
                </div>
              ))}
            </div>
            <div className="hidden md:block" />
            <div className="grid">
              {b.list.map(([name, size, who, text, waves], i) => (
                <div key={name} className={layer(i)} aria-hidden={i !== active}>
                  <h3 className="display h-md flex justify-between gap-4 md:hidden">{name}<span dir="ltr">{size}</span></h3>
                  <p className="mt-2 text-lg font-semibold leading-snug md:mt-0 md:text-2xl">{who}</p>
                  <p className="mt-2 max-w-sm md:mt-3 md:text-lg">{text}</p>
                  <p className="mt-3 md:mt-6"><span className="opacity-80">{b.waves}</span><br className="hidden md:block" /> <strong className="font-semibold">{waves}</strong></p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="pointer-events-auto flex gap-1.5" role="group" aria-label={b.h}>
              {b.list.map(([name], i) => (
                <button key={name} type="button" aria-pressed={i === active} onClick={() => scrollToY(yAt(ref.current, STOPS[i]))}
                  className={`rounded-full border border-current px-4 py-2 text-sm font-semibold transition-colors ${i === active ? "bg-[var(--fg)] [&>span]:text-[var(--bg)]" : ""}`}>
                  <span>{name}</span>
                </button>
              ))}
            </div>
            <p aria-hidden="true" className="hidden items-center gap-2 text-[15px] md:flex"><MoveHorizontal size={18} />{b.drag}</p>
            <a href="#contact" onClick={go("contact")} className="link pointer-events-auto text-[15px] font-semibold">{b.ask}</a>
          </div>
        </div>
      </div>
    </section>
  );
}
