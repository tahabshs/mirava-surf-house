import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import gsap from "gsap";
import { useT } from "../i18n/index.jsx";
import { stagePrepared, useImmersive, useScrollLock } from "../lib/motion.js";
import { Logo } from "./Logo.jsx";

const SEEN = "house-intro";
const seen = () => { try { return sessionStorage.getItem(SEEN); } catch { return null; } };

/** The page itself already shows the logo when somebody arrives here first: how long ago, in seconds. */
function takeOver() {
  const { classList } = document.documentElement;
  if (!classList.contains("curtain")) return null;
  classList.remove("curtain");
  return (performance.now() - (performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? performance.now())) / 1000;
}

/** Short curtain, once per visit: the logo surfaces, then the tide goes out. */
export default function Intro({ onDone }) {
  const { t } = useT();
  const immersive = useImmersive();
  const [gone, setGone] = useState(() => !immersive || Boolean(seen()) || window.location.hash.length > 1);
  const [shown] = useState(takeOver);
  const root = useRef(null);
  const tl = useRef(null);
  useScrollLock(!gone);

  useEffect(() => {
    if (gone) { onDone(); return; }
    const tide = { y: 0 };
    const start = shown === null ? 1.15 : Math.max(0.3, 1.15 - shown);
    const draw = () => {
      const pts = Array.from({ length: 25 }, (_, i) => {
        const x = i / 24;
        const y = 104 - tide.y * 1.2 + Math.sin(x * 7 + tide.y * 0.06) * 3 * Math.min(1, tide.y / 12);
        return `${x * 100}% ${y}%`;
      });
      if (root.current) root.current.style.clipPath = `polygon(0 0, 100% 0, ${pts.reverse().join(",")})`;
    };
    let live = true;
    const hold = () => { tl.current.pause(); Promise.race([stagePrepared, new Promise((ok) => setTimeout(ok, 900))]).then(() => live && tl.current.play()); };
    tl.current = gsap.timeline({ onComplete: () => setGone(true) })
      .add(hold, start)
      .add(() => { flushSync(onDone); /* the hero takes its places before the curtain moves */ try { sessionStorage.setItem(SEEN, "1"); } catch { /* ignore */ } }, start + 0.01)
      .to(tide, { y: 100, duration: 0.95, ease: "power2.inOut", onUpdate: draw }, start + 0.02);
    return () => { live = false; tl.current.kill(); };
  }, [gone]);

  if (gone) return null;
  return (
    <div ref={root} className="fixed inset-0 z-[100] grid place-items-center bg-ink">
      <Logo kind="mark" className={`curtain-mark text-center text-5xl text-foam ${shown === null ? "rise" : ""}`} />
      <button type="button" onClick={() => tl.current?.timeScale(6)} className="absolute bottom-6 end-6 px-3 py-2 text-sm text-foam/80 hover:text-foam">{t.skip}</button>
    </div>
  );
}
