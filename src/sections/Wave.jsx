import { ArrowUpRight } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { sceneTimeline, useImmersive, useScene } from "../lib/motion.js";
import { photo } from "../lib/site.js";
import { Link } from "../router.jsx";
import { lerp, smooth, span } from "../lib/math.js";

/** Edge of the breaking wave as a clip-path; x runs from 1.15 (off right) to -0.15 (off left). */
function breakingEdge(x) {
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const y = i / 28;
    const curl = Math.sin(y * 5.2 + x * 7) * 0.035 + Math.sin(y * 13 - x * 11) * 0.012 - Math.pow(1 - y, 3) * 0.1;
    pts.push(`${((x + curl) * 100).toFixed(2)}% ${(y * 100).toFixed(1)}%`);
  }
  return `polygon(${pts.join(",")}, 100% 100%, 100% 0%)`;
}

/** Same wave, twice: empty, then ridden. Scrolling breaks it. `rises`: comes up over the end of the dive, when no forecast stands between them. */
export default function Wave({ rises }) {
  const { t } = useT();
  const s = t.surf;
  const immersive = useImmersive();
  const ref = useScene((el) => {
    const $ = (n) => el.querySelector(`[data-${n}]`);
    const [frame, ride, read, home, edge] = ["frame", "ride", "read", "home", "edge"].map($);
    const tl = sceneTimeline(el, (p) => {
      const open = smooth(span(p, 0, 0.22));
      frame.style.clipPath = `inset(${lerp(16, 0, open)}% ${lerp(18, 0, open)}% round ${lerp(48, 0, open)}px)`;
      const x = lerp(1.15, -0.15, span(p, 0.4, 0.8));
      ride.style.clipPath = breakingEdge(x);
      edge.style.clipPath = breakingEdge(x - 0.012);
    });
    tl.fromTo("[data-zoom]", { scale: 1.22 }, { scale: 1, duration: 1 }, 0)
      .fromTo(read, { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.12, ease: "power2.out" }, 0.14)
      .to(read, { xPercent: -30, autoAlpha: 0, duration: 0.16, ease: "power1.in" }, 0.46)
      .fromTo(home, { xPercent: 40, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 0.18, ease: "power2.out" }, 0.62)
      .set({}, {}, 1);
  });

  return (
    <section id="surf" className={`section bg-ink ${rises && immersive ? "-mt-[45vh]" : ""}`}>
      {rises && <svg aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-full -mb-px h-[7vw] max-h-32 w-full fill-ink"><path d="M0 120V74C180 18 330 4 520 34s300 74 520 58 300-62 400-70v98z" /></svg>}
      {immersive ? (
        <div ref={ref} className="relative h-[270vh]">
          <h2 className="sr-only">{s.h.join(" ")}</h2>
          <div className="scene">
            <div data-frame className="absolute inset-0">
              <img data-zoom src={photo("q")} alt="" className="absolute inset-0 h-full w-full object-cover will-change-transform" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent to-60%" />
              <div data-edge className="absolute inset-0 bg-foam/80" />
              <div data-ride className="absolute inset-0">
                <img data-zoom src={photo("d")} alt="" className="absolute inset-0 h-full w-full object-cover will-change-transform object-[42%_50%]" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
              </div>
            </div>
            <p data-read aria-hidden="true" className="display h-xl gutter absolute inset-x-0 bottom-[9vh]">{s.h[0]}</p>
            <p data-home aria-hidden="true" className="display h-xl gutter absolute inset-x-0 bottom-[9vh] text-end">{s.h[1]}</p>
          </div>
        </div>
      ) : (
        <div className="relative">
          <img src={photo("d")} alt="" loading="lazy" className="h-[70vh] w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink to-transparent" />
          <h2 className="display h-xl gutter absolute inset-x-0 bottom-6">{s.h.map((l) => <span key={l} className="block">{l}</span>)}</h2>
        </div>
      )}
      <div className="gutter relative z-[2] grid gap-14 pb-36 pt-20 md:pb-52 md:pt-32 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <p data-rise className="max-w-sm text-xl leading-relaxed">{s.p}</p>
          <Link data-rise to="surf" className="mt-7 inline-flex items-center gap-2 font-semibold text-sun"><span className="link">{t.nav.surfMore}</span><ArrowUpRight size={18} className="rtl:-scale-x-100" /></Link>
        </div>
        <ul className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
          {s.items.map(([name, text], i) => (
            <li key={name} data-rise style={{ "--i": i }}>
              <h3 className="display h-md">{name}</h3>
              <p className="mt-2 max-w-xs text-foam/85">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
