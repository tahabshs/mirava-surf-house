import { useState } from "react";
import { useT } from "../i18n/index.jsx";
import { sceneTimeline, scrollToY, useImmersive, useScene, yAt } from "../lib/motion.js";
import { clamp, span } from "../lib/math.js";
import Lightbox from "../components/Lightbox.jsx";

// x/y: offset from centre in % of the scene. ratio: width / height.
const IMAGES = [
  { src: "/assets/d.jpg", x: -21, y: -6, ratio: 16 / 9 },
  { src: "/assets/s4.jpg", x: 24, y: 6, ratio: 3 / 4 },
  { src: "/assets/s3.jpg", x: -25, y: 8, ratio: 3 / 4 },
  { src: "/assets/poster.jpg", x: 20, y: -9, ratio: 16 / 9 },
  { src: "/assets/s1.jpg", x: 27, y: 7, ratio: 3 / 4 },
  { src: "/assets/s6.jpg", x: -20, y: -4, ratio: 4 / 3 },
  { src: "/assets/s2.jpg", x: 23, y: 3, ratio: 9 / 16 },
  { src: "/assets/q.jpg", x: 0, y: 0, ratio: 16 / 9 },
];
const GAP = 900; // distance between photos, px
const VIEW = 1000; // perspective
const LEAD = 1500; // the title is alone before the first photo arrives
const TRAVEL = (IMAGES.length - 1) * GAP + LEAD;

/** Photos hang in the dark one behind the other; scrolling flies you through them. */
export default function Gallery() {
  const { t } = useT();
  const g = t.gal;
  const immersive = useImmersive();
  const [open, setOpen] = useState(null);

  const ref = useScene((el) => {
    const cards = [...el.querySelectorAll("[data-photo]")];
    const title = el.querySelector("[data-title]");
    sceneTimeline(el, (p) => {
      const cam = p * TRAVEL;
      cards.forEach((c, i) => {
        const z = cam - i * GAP - LEAD;
        const near = i === cards.length - 1 ? 1 : 1 - span(z, 320, 620);
        const o = clamp(span(z, -2600, -900) * near);
        c.style.transform = `translate3d(-50%,-50%,${Math.min(z, 860)}px)`;
        c.style.opacity = o.toFixed(3);
        c.style.visibility = o < 0.01 ? "hidden" : "visible";
        c.style.pointerEvents = o > 0.35 ? "auto" : "none";
      });
      title.style.transform = `translateZ(${Math.min(cam * 0.9, 900)}px)`;
      title.style.opacity = String(1 - span(cam, 250, 800));
    }).set({}, {}, 1);
  });

  const photo = (img, i) => ({
    type: "button",
    onClick: () => setOpen(i),
    "aria-label": `${g.open} ${i + 1}`,
  });

  return (
    <section id="gallery" ref={ref} className={`section bg-ink ${immersive ? "h-[440vh]" : "gutter py-24 md:py-36"}`}>
      {immersive ? (
        <div className="scene" style={{ perspective: VIEW }}>
          <div className="pointer-events-none absolute inset-0 [transform-style:preserve-3d]">
            <div data-title className="gutter pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center text-center">
              <h2 className="display text-[clamp(3rem,13vw,13rem)]">{g.h}</h2>
              <p className="mt-6 max-w-sm text-foam/85">{g.note}</p>
            </div>
            {IMAGES.map((img, i) => (
              <button key={img.src} data-photo {...photo(img, i)}
                onFocus={(e) => e.target.matches(":focus-visible") && scrollToY(yAt(ref.current, clamp((i * GAP + LEAD - 140) / TRAVEL)))}
                className="group absolute overflow-hidden"
                style={{ left: `${50 + img.x}%`, top: `${52 + img.y}%`, aspectRatio: img.ratio, width: `min(${img.ratio > 1 ? "58vw" : "36vw"}, ${68 * img.ratio}vh)`, zIndex: IMAGES.length - i }}>
                <img src={img.src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-1000 ease-swell group-hover:scale-105" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <h2 className="display h-lg">{g.h}</h2>
          <p className="mt-4 max-w-sm text-foam/85">{g.note}</p>
          <div className="mt-12 columns-2 gap-4 lg:columns-3">
            {IMAGES.map((img, i) => <button key={img.src} {...photo(img, i)} className="mb-4 block w-full"><img src={img.src} alt="" loading="lazy" className="w-full" /></button>)}
          </div>
        </>
      )}
      {open !== null && <Lightbox images={IMAGES} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </section>
  );
}
