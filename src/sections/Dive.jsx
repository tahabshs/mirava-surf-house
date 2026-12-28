import { Fragment, useEffect } from "react";
import gsap from "gsap";
import { ArrowDown } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { go, sceneTimeline, scrollToY, useImmersive, useScene, yAt } from "../lib/motion.js";
import { useLink } from "../router.jsx";
import { formatMetres } from "../lib/format.js";
import { Button } from "../components/ui.jsx";

const REST = 118; // resting letter width, in % (the font runs 75..125)

/** Splits Latin text into letters that can float and swell. Arabic is joined, so it stays whole. */
function SwellLine({ text, whole, className = "" }) {
  if (whole) return <span className={`block ${className}`}><span data-float className="inline-block"><span data-letter className="inline-block">{text}</span></span></span>;
  return (
    <span aria-hidden="true" className={`block ${className}`}>
      {text.split(" ").map((word, w) => (
        <Fragment key={w}>
          {w > 0 && " "}
          <span className="inline-block whitespace-nowrap">
            {[...word].map((c, i) => (
              <span key={i} data-float className="inline-block"><span data-letter className="letter">{c}</span></span>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

function HeroCopy({ surf }) {
  const { t, lang } = useT();
  const whole = lang === "ar";
  const h = t.hero;
  const book = useLink("book");
  const dive = (e) => {
    e.preventDefault();
    const el = document.getElementById("home");
    scrollToY(document.querySelector(".scene") ? yAt(el, 0.58) : window.innerHeight);
  };
  return (
    <div className="gutter flex h-full flex-col justify-end pb-7 md:pb-9">
      <h1 className="display h-xl" aria-label={whole ? undefined : h.h.join(" ")}>
        <SwellLine text={h.h[0]} whole={whole} />
        <SwellLine text={h.h[1]} whole={whole} className="text-end" />
      </h1>
      <div data-hero className="mt-7 flex flex-col gap-6 md:mt-10 md:flex-row md:items-center md:justify-between">
        <p className="max-w-md text-[17px] leading-relaxed">{h.s}</p>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
          {surf.report && (
            <a href="#report" onClick={go("report")} className="hidden text-[15px] leading-snug lg:block">
              {h.now}<br />
              <strong dir="ltr" className="inline-block font-semibold text-sun">{formatMetres(surf.report.now.height, lang)}, {surf.report.now.water.toLocaleString(lang, { maximumFractionDigits: 0 })} °C</strong>
            </a>
          )}
          <Button magnetic {...book}>{t.nav.book}</Button>
          <a href="#manifesto" onClick={dive} className="inline-flex items-center gap-2 py-2 text-[15px] font-semibold"><span className="link">{h.dive}</span><ArrowDown size={17} /></a>
        </div>
      </div>
    </div>
  );
}

function Manifesto() {
  const { t } = useT();
  return (
    <div id="manifesto" className="gutter flex h-full flex-col justify-end pb-[9vh] md:justify-center md:pb-0 md:pt-16">
      <h2 className="display h-xl">
        {t.phil.h.map((l) => <span key={l} data-deep className="block">{l}</span>)}
      </h2>
      <div className="mt-8 grid max-w-3xl gap-5 text-[17px] leading-relaxed md:mt-12 md:grid-cols-2 md:gap-10">
        {t.phil.p.map((p) => <p key={p} data-deep>{p}</p>)}
      </div>
    </div>
  );
}

/** Hero and duck-dive: over the water, under it, and out into daylight. */
export default function Dive({ ready, surf, videoRef }) {
  const { lang } = useT();
  const immersive = useImmersive();

  const ref = useScene((el) => {
    const q = gsap.utils.selector(el);
    const tl = sceneTimeline(el);
    tl.to(q("[data-float]"), { y: () => -window.innerHeight * 0.5, rotation: (i) => [-14, 9, -6, 16, -10][i % 5], duration: 0.26, stagger: { amount: 0.07, from: "random" }, ease: "power1.in" }, 0.04)
      .to(q("[data-float]"), { opacity: 0, duration: 0.1, stagger: { amount: 0.05, from: "random" } }, 0.22)
      .to(q("[data-hero]"), { y: -90, autoAlpha: 0, duration: 0.09 }, 0.04)
      .set(q("[data-hero-layer]"), { autoAlpha: 0 }, 0.38)
      .fromTo(q("[data-deep]"), { y: 110, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.1, stagger: 0.025, ease: "power2.out" }, 0.38)
      .to(q("[data-deep]"), { y: -140, autoAlpha: 0, duration: 0.08, stagger: 0.012, ease: "power1.in" }, 0.68)
      .set({}, {}, 1);
  });

  // Letters arrive on a swell, then settle.
  useEffect(() => {
    if (!ready || !immersive || !ref.current) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-letter]", { yPercent: 90, opacity: 0, duration: 1.1, stagger: 0.022, ease: "power3.out" });
      if (lang !== "ar") gsap.fromTo(".letter", { "--w": 75 }, { "--w": REST, duration: 1.7, stagger: 0.03, ease: "elastic.out(1,.55)" });
      gsap.from("[data-hero] > *", { y: 24, opacity: 0, duration: 1, delay: 0.45, stagger: 0.1, ease: "power3.out" });
    }, ref);
    return () => ctx.revert();
  }, [ready, immersive, lang]);

  // Letters near the pointer widen, as if a swell passed under them.
  useEffect(() => {
    const el = ref.current;
    if (!immersive || !el || lang === "ar" || !window.matchMedia("(hover: hover)").matches) return;
    const h1 = el.querySelector("h1");
    const letters = [...el.querySelectorAll(".letter")];
    const move = (e) => {
      if (window.scrollY > window.innerHeight * 0.15) return;
      const boxes = letters.map((l) => l.getBoundingClientRect()); // read first, then write
      letters.forEach((l, i) => {
        const b = boxes[i];
        const d = Math.hypot(e.clientX - b.x - b.width / 2, (e.clientY - b.y - b.height / 2) * 0.8);
        const w = 125 - 45 * Math.min(1, d / (window.innerWidth * 0.34));
        gsap.to(l, { "--w": w, duration: 0.8, ease: "power2.out", overwrite: "auto" });
      });
    };
    const leave = () => gsap.to(letters, { "--w": REST, duration: 1.4, ease: "elastic.out(1,.5)", overwrite: "auto" });
    h1.addEventListener("pointermove", move);
    h1.addEventListener("pointerleave", leave);
    return () => { h1.removeEventListener("pointermove", move); h1.removeEventListener("pointerleave", leave); };
  }, [immersive, lang]);

  const video = (
    <>
      <video ref={videoRef} className="fallback-video h-full w-full object-cover" autoPlay={immersive} muted loop playsInline preload="auto" poster="/assets/poster.jpg" aria-hidden="true" tabIndex={-1}>
        <source media="(max-width: 767px)" src="/assets/hero-mobile.mp4" type="video/mp4" />
        <source src="/assets/hero.mp4" type="video/mp4" />
      </video>
      <div className="fallback-video absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-ink/45" />
    </>
  );

  if (!immersive)
    return (
      <section id="home" className="bg-petrol">
        <div className="relative h-[100svh] min-h-[600px]">
          <div className="absolute inset-0">{video}</div>
          <div className="relative h-full"><HeroCopy surf={surf} /></div>
        </div>
        <div className="py-24 md:py-36"><Manifesto /></div>
      </section>
    );

  return (
    <section id="home" ref={ref} className="section h-[400vh]">
      <div className="bg bg-foam">
        <div className="sticky top-0 h-[100svh]">{video}</div>
      </div>
      <div className="scene">
        <div data-hero-layer className="absolute inset-0"><HeroCopy surf={surf} /></div>
        <div className="pointer-events-none absolute inset-0"><Manifesto /></div>
      </div>
    </section>
  );
}
