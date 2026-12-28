import gsap from "gsap";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ArrowUpRight } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { mapsEmbed, mapsLink } from "../config/site.js";
import { useScene } from "../lib/motion.js";
import { Button, Lines, Swash } from "../components/ui.jsx";

gsap.registerPlugin(MotionPathPlugin);
const ROAD = "M196 92C300 92 318 150 420 158s120 74 236 84 150 38 300 40";

export default function Location() {
  const { t } = useT();
  const l = t.loc;
  const ref = useScene((el) => {
    const q = gsap.utils.selector(el);
    gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: q("[data-hill]"), start: "top 75%", end: "bottom 45%", scrub: 0.5 } })
      .fromTo(q("[data-road]"), { strokeDashoffset: 1 }, { strokeDashoffset: 0 }, 0)
      .fromTo(q("[data-car]"), { motionPath: { path: ROAD, start: 0, end: 0 } }, { motionPath: { path: ROAD, start: 0, end: 1 }, immediateRender: true }, 0);
  });
  return (
    <section id="location" ref={ref} className="section text-ink">
      <div className="bg bg-foam"><Swash className="text-foam" /></div>
      <div className="content pb-36 pt-20 md:pb-52 md:pt-28">
        <div className="gutter"><Lines lines={[l.h]} className="h-xl max-w-[11em]" /></div>
        <svg data-hill role="img" aria-label={l.p} viewBox="0 0 1200 330" className="mt-6 block w-full rtl:-scale-x-100">
          <path d="M0 116C80 92 130 92 200 94c110 0 124 58 224 66s120 74 236 84 150 38 300 40h240v46H0z" fill="#ffb071" />
          <path d="M930 290q34-14 68 0t68 0 68 0 68 0v40H930z" fill="#1c7f72" />
          <path d={ROAD} fill="none" stroke="#04222b" strokeOpacity=".25" strokeWidth="2" strokeDasharray="2 7" />
          <path data-road d={ROAD} pathLength="1" fill="none" stroke="#04222b" strokeWidth="3" strokeDasharray="1" strokeDashoffset="0" />
          {/* the house, with its rooftop */}
          <path d="M150 94V44h26V30h34v14h22v50z" fill="#04222b" />
          <path d="M162 94V74a8 8 0 0 1 16 0v20zM196 58h12v14h-12z" fill="#ffb071" />
          <circle data-car r="9" fill="#f2703d" stroke="#e8f2ee" strokeWidth="3" cx="0" cy="0" />
          <g className="text-[20px] font-semibold" fill="#04222b">
            {[[l.hill, 191, 20], [l.drive, 560, 168], [l.beach, 1040, 262]].map(([label, x, y]) => (
              <text key={label} x={x} y={y} textAnchor="middle" className="[transform-box:fill-box] [transform-origin:center] rtl:-scale-x-100 max-md:text-[34px]">{label}</text>
            ))}
          </g>
        </svg>
        <div className="gutter mt-14 grid gap-10 lg:grid-cols-[1fr_1.7fr] lg:gap-20">
          <div data-rise>
            <p className="text-xl leading-relaxed">{l.p}</p>
            <address className="mt-5 not-italic">{l.addr}</address>
            <Button tone="ink" href={mapsLink} target="_blank" rel="noopener noreferrer" className="mt-8">{l.cta}<ArrowUpRight size={18} className="rtl:-scale-x-100" /></Button>
          </div>
          <iframe title={l.addr} src={mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-[380px] w-full border-0 bg-glass/20 lg:h-[460px]" />
        </div>
      </div>
    </section>
  );
}
