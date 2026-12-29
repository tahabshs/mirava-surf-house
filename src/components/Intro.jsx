import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useT } from "../i18n/index.jsx";
import { useImmersive, useScrollLock } from "../lib/motion.js";
import { Logo } from "./Logo.jsx";

const SEEN = "house-intro";
const seen = () => { try { return sessionStorage.getItem(SEEN); } catch { return null; } };

/** Short curtain, once per visit: the logo surfaces, then the tide goes out. */
export default function Intro({ onDone }) {
  const { t } = useT();
  const immersive = useImmersive();
  const [gone, setGone] = useState(() => !immersive || Boolean(seen()) || window.location.hash.length > 1);
  const root = useRef(null);
  const tl = useRef(null);
  useScrollLock(!gone);

  useEffect(() => {
    if (gone) { onDone(); return; }
    const tide = { y: 0 };
    const draw = () => {
      const pts = Array.from({ length: 25 }, (_, i) => {
        const x = i / 24;
        const y = 104 - tide.y * 1.2 + Math.sin(x * 7 + tide.y * 0.06) * 3 * Math.min(1, tide.y / 12);
        return `${x * 100}% ${y}%`;
      });
      if (root.current) root.current.style.clipPath = `polygon(0 0, 100% 0, ${pts.reverse().join(",")})`;
    };
    tl.current = gsap.timeline({ onComplete: () => setGone(true) })
      .from("[data-mark]", { yPercent: 60, rotate: -6, autoAlpha: 0, duration: 0.9, ease: "power3.out" })
      .add(() => { onDone(); try { sessionStorage.setItem(SEEN, "1"); } catch { /* ignore */ } }, 1.15)
      .to(tide, { y: 100, duration: 0.95, ease: "power2.inOut", onUpdate: draw }, 1.15);
    return () => tl.current.kill();
  }, [gone]);

  if (gone) return null;
  return (
    <div ref={root} className="fixed inset-0 z-[100] grid place-items-center bg-ink">
      <div data-mark><Logo kind="mark" className="w-[58vw] max-w-[340px] text-center text-5xl text-foam" /></div>
      <button type="button" onClick={() => tl.current?.timeScale(6)} className="absolute bottom-6 end-6 px-3 py-2 text-sm text-foam/80 hover:text-foam">{t.skip}</button>
    </div>
  );
}
