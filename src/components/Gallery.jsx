import { useEffect, useRef, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { Lines } from "./ui.jsx";
const imgs = [
  [1, "aspect-[16/10]", "50% 50%"],
  [3, "aspect-[3/4]", "62% 50%"],
  [4, "aspect-square", "45% 40%"],
  [5, "aspect-[4/5]", "50% 50%"],
  [6, "aspect-[16/10]", "50% 50%"],
  [2, "aspect-[3/4]", "25% 50%"],
];
export default function Gallery() {
  const { t, lang } = useT();
  const g = t.gal;
  const [i, setI] = useState(null);
  const btn = useRef(null),
    last = useRef(null);
  const step = (d) => setI((x) => (x + d + imgs.length) % imgs.length);
  useEffect(() => {
    if (i === null) return;
    const k = (e) => {
      if (e.key === "Escape") setI(null);
      if (e.key === "ArrowRight") step(lang === "ar" ? -1 : 1);
      if (e.key === "ArrowLeft") step(lang === "ar" ? 1 : -1);
    };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    window.__lenis?.stop();
    btn.current?.focus();
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
      window.__lenis?.start();
      last.current?.focus();
    };
  }, [i, lang]);
  return (
    <section
      id="gallery"
      className="bg-ocean px-4 py-24 md:px-10 md:py-32 lg:px-16"
    >
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-12 flex flex-col gap-3 px-2 md:flex-row md:items-end md:justify-between">
          <Lines
            lines={[g.h]}
            className="font-serif font-light text-[clamp(2.6rem,6vw,5.5rem)] leading-none"
          />
          <p className="max-w-xs text-sm text-ivory/60">{g.note}</p>
        </div>
        <div className="columns-2 gap-3 md:gap-5 lg:columns-3">
          {imgs.map(([n, ar, pos], idx) => (
            <button
              key={n}
              data-fade
              onClick={(e) => {
                last.current = e.currentTarget;
                setI(idx);
              }}
              aria-label={g.open + " " + (idx + 1)}
              className="group mb-3 block w-full overflow-hidden md:mb-5"
            >
              <img
                src={`/assets/s${n}.jpg`}
                alt=""
                loading="lazy"
                decoding="async"
                className={`${ar} w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.06]`}
                style={{ objectPosition: pos }}
              />
            </button>
          ))}
        </div>
      </div>
      {i !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={g.h}
          className="fixed inset-0 z-[90] grid place-items-center bg-abyss/95 p-4"
          onClick={() => setI(null)}
        >
          <img
            src={`/assets/s${imgs[i][0]}.jpg`}
            alt=""
            className="max-h-[85vh] max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            ref={btn}
            onClick={() => setI(null)}
            aria-label={t.close}
            className="absolute end-4 top-4 grid h-11 w-11 place-items-center"
          >
            <X />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              step(-1);
            }}
            aria-label={g.prev}
            className="absolute start-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center"
          >
            <ChevronLeft className="rtl:rotate-180" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              step(1);
            }}
            aria-label={g.next}
            className="absolute end-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center"
          >
            <ChevronRight className="rtl:rotate-180" />
          </button>
        </div>
      )}
    </section>
  );
}
