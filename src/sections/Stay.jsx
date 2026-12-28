import gsap from "gsap";
import { useT } from "../i18n/index.jsx";
import { useImmersive, useScene } from "../lib/motion.js";
import { isMood, photo } from "../lib/site.js";
import { useLink } from "../router.jsx";
import { Button, Lines, Swash } from "../components/ui.jsx";

/** A pair of carved doors that swing open in 3D as they reach you. */
function Doorway({ slot, pos, title, text, tag, className = "" }) {
  const immersive = useImmersive();
  return (
    <article data-doorway className={className}>
      <div className="arch relative aspect-[3/4.3] bg-ink [perspective:1100px]">
        <img data-room src={photo(slot)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: pos }} />
        {immersive && <><span data-l className="door door-l" /><span data-r className="door door-r" /></>}
      </div>
      <h3 className="display h-md mt-7">{title}</h3>
      <p className="mt-2 max-w-xs text-lg text-ink/85">{text}</p>
      {isMood(slot) && <p className="mt-3 text-sm text-ink/75">{tag}</p>}
    </article>
  );
}

export default function Stay() {
  const { t } = useT();
  const s = t.stay;
  const book = useLink("book");
  const rooms = useLink("rooms");
  const ref = useScene((el) => {
    el.querySelectorAll("[data-doorway]").forEach((d) => {
      const q = gsap.utils.selector(d);
      gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: d, start: "top 72%", end: "top 8%", scrub: 0.6 } })
        .to(q("[data-l]"), { rotateY: -104 }, 0)
        .to(q("[data-r]"), { rotateY: 104 }, 0)
        .fromTo(q("[data-room]"), { scale: 1.45 }, { scale: 1.02 }, 0);
    });
  });
  return (
    <section id="stay" ref={ref} className="section text-ink">
      <div className="bg bg-foam"><Swash className="text-foam" flip /></div>
      <div className="content gutter pb-40 pt-20 md:pb-60 md:pt-32">
        <Lines lines={[s.h]} className="h-xl" />
        <p data-rise className="mt-4 max-w-xs text-xl leading-snug">{s.p}</p>
        <div className="mt-16 grid gap-16 md:grid-cols-2 md:gap-[22vw] lg:px-[4vw]">
          <Doorway slot="s6" pos="34% 50%" title={s.shared[0]} text={s.shared[1]} tag={t.gal.tag} />
          <Doorway slot="s2" pos="50% 70%" title={s.priv[0]} text={s.priv[1]} tag={t.gal.tag} className="md:mt-44" />
        </div>
        <div data-rise className="mt-20 flex flex-wrap items-center gap-x-8 gap-y-5">
          <Button tone="ink" {...book}>{t.nav.book}</Button>
          <a {...rooms} className="link font-semibold">{s.note}</a>
        </div>
      </div>
    </section>
  );
}
