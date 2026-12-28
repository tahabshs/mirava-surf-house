import gsap from "gsap";
import { useT } from "../i18n/index.jsx";
import { useScene } from "../lib/motion.js";
import { isMood, photo } from "../lib/site.js";
import { Link } from "../router.jsx";
import { Lines } from "../components/ui.jsx";

// bulbs hang on a parabola between two poles
const BULBS = Array.from({ length: 17 }, (_, i) => {
  const x = (i + 0.5) / 17;
  return { x: x * 1440, y: 14 + 4 * 92 * x * (1 - x) };
});

/** The sun sets into the sea; then the rooftop lights come on one by one. */
export default function Evening() {
  const { t } = useT();
  const ref = useScene((el) => {
    const q = gsap.utils.selector(el);
    gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: q("[data-sunset]"), start: "top 85%", end: "bottom 45%", scrub: true } })
      .fromTo(q("[data-sun]"), { yPercent: -55 }, { yPercent: 115 }, 0)
      .fromTo(q("[data-swell-a]"), { xPercent: 0 }, { xPercent: -9 }, 0)
      .fromTo(q("[data-swell-b]"), { xPercent: -9 }, { xPercent: 0 }, 0);
    gsap.timeline({ scrollTrigger: { trigger: q("[data-lights]"), start: "top 78%", end: "top 25%", scrub: 0.4 } })
      .fromTo(q("[data-bulb]"), { opacity: 0.12 }, { opacity: 1, duration: 0.2, stagger: { each: 0.1, from: "center" } });
    gsap.fromTo(q("[data-photo]"), { rotateY: 16, rotateX: 7, scale: 0.9 }, { rotateY: -7, rotateX: -3, scale: 1, ease: "none", scrollTrigger: { trigger: q("[data-photo]"), start: "top bottom", end: "bottom top", scrub: true } });
  });
  return (
    <section id="life" ref={ref} className="section bg-ink">
      <div data-sunset aria-hidden="true" className="relative z-[2] h-[78vh] overflow-clip bg-gradient-to-b from-sun via-ember to-[#7c3b45]">
        <div data-sun className="absolute left-1/2 top-[18%] h-[min(44vh,58vw)] w-[min(44vh,58vw)] -translate-x-1/2 rounded-full bg-[#ffe9c9]" />
        <svg viewBox="0 0 1600 260" preserveAspectRatio="none" className="absolute -bottom-px left-0 h-[42%] w-[max(112%,1000px)] max-w-none">
          <path data-swell-a d="M0 74q100-44 200 0t200 0 200 0 200 0 200 0 200 0 200 0 200 0 200 0v186H0z" fill="#063b47" />
          <path data-swell-b d="M0 146q133-52 266 0t266 0 266 0 266 0 266 0 266 0 266 0v114H0z" fill="#04222b" />
        </svg>
      </div>
      <div className="content pb-32 md:pb-44">
        <svg data-lights aria-hidden="true" viewBox="0 0 1440 150" className="block w-full min-w-[720px]">
          <path d="M0 14Q720 198 1440 14" fill="none" stroke="#e8f2ee" strokeOpacity=".4" strokeWidth="1.5" />
          {BULBS.map((b) => (
            <g key={b.x} data-bulb transform={`translate(${b.x} ${b.y})`}>
              <circle cy="13" r="26" fill="#ffb071" opacity=".14" />
              <path d="M-3 0h6v6h-6z" fill="#e8f2ee" opacity=".5" />
              <circle cy="13" r="7.5" fill="#ffd9a8" />
            </g>
          ))}
        </svg>
        <div className="gutter mt-10 grid items-center gap-16 lg:grid-cols-[1.25fr_1fr] lg:gap-24">
          <div>
            <Lines lines={[t.life.h]} className="h-lg" />
            <dl className="mt-14 space-y-9">
              {t.life.cols.map(([name, items], i) => (
                <div key={name} data-rise style={{ "--i": i }} className="grid gap-2 sm:grid-cols-[13rem_1fr] sm:gap-8">
                  <dt className="display h-md text-sun"><Link to={["food", "rooftop", "beauty"][i]} className="link">{name}</Link></dt>
                  <dd className="text-lg leading-relaxed">{items.map((x) => <span key={x} className="block">{x}</span>)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <figure className="[perspective:1100px]">
            <img data-photo src={photo("s6")} alt="" loading="lazy" decoding="async" width="736" height="552" className="w-full" />
            {isMood("s6") && <figcaption className="mt-5 text-sm text-foam/80">{t.gal.tag}</figcaption>}
          </figure>
        </div>
      </div>
    </section>
  );
}
