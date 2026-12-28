import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n/index.jsx";
import { sceneTimeline, scrollToY, useImmersive, useScene, yAt } from "../lib/motion.js";
import { photo } from "../lib/site.js";
import { clamp, smooth } from "../lib/math.js";
import { Swash } from "../components/ui.jsx";

/** Open-air cinema: no photo exists yet, so it is drawn, with the surf film on the screen. */
function OpenAirCinema({ playing }) {
  const video = useRef(null);
  useEffect(() => {
    if (playing) video.current?.play().catch(() => {});
    else video.current?.pause();
  }, [playing]);
  return (
    <div className="stars relative h-full w-full bg-[#071a2b] [perspective:700px]">
      <div className="absolute inset-x-[9%] top-[30%] aspect-video origin-bottom bg-foam p-1.5 shadow-[0_0_90px_10px_rgba(255,176,113,.35)] [transform:rotateY(-9deg)_rotateX(3deg)]">
        <video ref={video} src="/assets/hero-mobile.mp4" poster="/assets/d.jpg" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} className="h-full w-full object-cover" />
      </div>
      <svg aria-hidden="true" viewBox="0 0 300 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 w-full fill-[#020c14]">
        <path d="M0 120V96h300v24z" />
        {[34, 78, 121, 172, 214, 262].map((x, i) => <path key={x} d={`M${x - 20} 120c0-24 8-30 20-30s20 6 20 30zM${x} ${88 - (i % 2) * 5}m-11 0a11 12 0 1 0 22 0a11 12 0 1 0-22 0`} />)}
      </svg>
    </div>
  );
}

const SHOTS = [
  { src: photo("s1"), pos: "50% 70%" },
  { src: photo("s3"), pos: "50% 55%" },
  { src: photo("poster"), pos: "60% 50%" },
  { cinema: true },
  { src: photo("s6"), pos: "40% 50%" },
];

const Shot = ({ shot, playing }) =>
  shot.cinema ? <OpenAirCinema playing={playing} />
    : <img src={shot.src} alt="" loading="lazy" decoding="async" draggable="false" className="h-full w-full object-cover" style={{ objectPosition: shot.pos }} />;

/** Five photos on the inside of a cylinder: you stand in the barrel and it turns around you. */
export default function Experiences() {
  const { t } = useT();
  const e = t.exp;
  const immersive = useImmersive();
  const [active, setActive] = useState(0);
  const last = e.items.length - 1;

  const ref = useScene((el) => {
    const cards = [...el.querySelectorAll("[data-card]")];
    const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
    sceneTimeline(el, (p) => {
      // rest on each card for a moment instead of sliding past at constant speed
      const raw = clamp((p - 0.04) / 0.92) * last;
      const base = Math.min(last - 1, Math.floor(raw));
      const at = base + smooth(clamp((raw - base - 0.18) / 0.64));
      const w = cards[0].offsetWidth;
      const step = 40;
      const R = (w * 1.14) / (2 * Math.tan((step * Math.PI) / 360));
      cards.forEach((c, i) => {
        const a = (i - at) * step * rtl;
        const far = Math.abs(i - at);
        c.style.transform = `translateZ(${R}px) rotateY(${-a}deg) translateZ(${-R}px)`;
        c.style.visibility = far > 1.9 ? "hidden" : "visible";
        c.style.opacity = String(1 - clamp((far - 1.1) / 0.7));
      });
      setActive(Math.round(at));
    }).set({}, {}, 1);
  });

  if (!immersive)
    return (
      <section id="experiences" className="gutter bg-sun py-24 text-ink md:py-36">
        <h2 className="display h-lg">{e.h}</h2>
        <ul className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
          {e.items.map(([name, text], i) => (
            <li key={name}>
              <div className="aspect-[4/5] overflow-hidden"><Shot shot={SHOTS[i]} /></div>
              <h3 className="display h-md mt-5">{name}</h3>
              <p className="mt-1">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <section id="experiences" ref={ref} className="section h-[400vh] text-ink">
      <div className="bg bg-sun"><Swash className="text-sun" /></div>
      <div className="scene flex flex-col">
        <h2 className="display h-md gutter pt-24 md:pt-28">{e.h}</h2>
        <div aria-hidden="true" className="relative flex-1 [perspective:1300px]">
          <div className="pointer-events-none absolute inset-0 [transform-style:preserve-3d]">
            {SHOTS.map((shot, i) => (
              <button key={i} type="button" tabIndex={-1} data-card onClick={() => scrollToY(yAt(ref.current, 0.04 + (0.92 * i) / last))}
                className="pointer-events-auto absolute inset-0 m-auto block aspect-[4/5] h-[min(50svh,86vw)] overflow-hidden md:aspect-[5/4] md:h-[min(52svh,40vw)]">
                <Shot shot={shot} playing={active === i} />
              </button>
            ))}
          </div>
        </div>
        <ul className="gutter grid pb-9 pt-4 md:pb-11">
          {e.items.map(([name, text], i) => (
            <li key={name} className={`flex flex-col justify-between gap-2 transition-[opacity,transform] duration-500 ease-swell [grid-area:1/1] md:flex-row md:items-end md:gap-10 ${i === active ? "" : `opacity-0 ${i < active ? "-translate-y-10" : "translate-y-10"}`}`}>
              <h3 className="display h-xl">{name}</h3>
              <p className="max-w-[17rem] text-lg leading-snug md:pb-3">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
