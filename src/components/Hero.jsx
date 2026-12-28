import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ArrowDown } from "lucide-react";
import { useT } from "../i18n/index.jsx";
export default function Hero({ ready }) {
  const { t } = useT();
  const ref = useRef(null);
  useEffect(() => {
    if (!ready || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const c = gsap.context(() => {
      gsap.from("[data-h] > span", {
        yPercent: 110,
        duration: 1.4,
        ease: "power4.out",
        stagger: 0.15,
      });
      gsap.from("[data-h2]", {
        opacity: 0,
        y: 20,
        duration: 1.2,
        delay: 0.6,
        stagger: 0.15,
        ease: "power3.out",
      });
    }, ref);
    return () => c.revert();
  }, [ready, t]);
  return (
    <section
      id="home"
      ref={ref}
      className="relative h-[100svh] min-h-[560px] overflow-hidden bg-abyss"
    >
      <video
        className="absolute inset-0 h-full w-full object-cover"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster="/assets/s1.jpg"
        aria-hidden="true"
      >
        <source
          media="(max-width:767px)"
          src="/assets/hero-mobile.mp4"
          type="video/mp4"
        />
        <source src="/assets/hero.mp4" type="video/mp4" />
      </video>
      <div className="absolute inset-0 bg-gradient-to-t from-abyss/85 via-abyss/20 to-abyss/40" />
      <div className="relative z-10 flex h-full flex-col justify-end px-6 pb-24 md:px-14 md:pb-20 lg:px-24">
        <h1 className="font-serif font-light leading-[.98] text-[clamp(2.6rem,9vw,7.5rem)] max-w-5xl">
          {t.hero.h.map((l, i) => (
            <span key={i} data-h className="rv block">
              <span className="block">{l}</span>
            </span>
          ))}
        </h1>
        <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <p
            data-h2
            className="max-w-md text-base leading-relaxed text-ivory/85 md:text-lg"
          >
            {t.hero.s}
          </p>
          <a data-h2 href="#philosophy" className="btn self-start text-ivory">
            {t.hero.cta}
          </a>
        </div>
      </div>
      <div className="absolute bottom-6 start-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[10px] tracking-[.3em] uppercase text-ivory/60 md:flex rtl:translate-x-1/2">
        {t.hero.scroll}
        <ArrowDown size={14} />
      </div>
    </section>
  );
}
