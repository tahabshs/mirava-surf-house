import { createContext, useContext, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useT } from "../i18n/index.jsx";
import { navigate } from "../router.jsx";
import { pathTo } from "../../shared/pages.js";

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

/** true: sticky scroll scenes + WebGL. false: the same content as a calm, static page. */
export const ImmersiveContext = createContext(true);
export const useImmersive = () => useContext(ImmersiveContext);

/** Settles once the graphics card is ready, or was found missing: preparing it holds up everything that moves. */
export let stageSettled;
export const stagePrepared = new Promise((ok) => { stageSettled = ok; });

const NO_3D = "house-no-3d";
/** A phone held sideways: too low for scenes that fill the screen. A phone held upright never gets this wide, even with its keyboard open. */
export const LOW_SCREEN = "(min-width: 560px) and (max-height: 480px)";
/** Known at once: the visitor's wish, and what this device could not do earlier in the visit. */
export function wantsImmersive() {
  if (window.matchMedia(`(prefers-reduced-motion: reduce), ${LOW_SCREEN}`).matches) return false;
  try { return !sessionStorage.getItem(NO_3D); } catch { return true; }
}
/** Remembered for this visit, so that nothing tries again. */
export function forget3d() {
  try { sessionStorage.setItem(NO_3D, "1"); } catch { /* private mode: it will be found out again */ }
}
/** Asks the graphics card, which can take a while: only once the page shows something. */
export function canDraw3d() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

let lenis = null;

export function useSmoothScroll(enabled) {
  useEffect(() => {
    if (!enabled) return;
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t) => lenis?.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenis = null;
    };
  }, [enabled]);
}

let locks = 0;
/** Freeze the page behind overlays. Safe to nest. */
export function useScrollLock(active) {
  useEffect(() => {
    if (!active) return;
    if (++locks === 1) {
      lenis?.stop();
      document.documentElement.style.overflow = "hidden";
    }
    return () => {
      if (--locks === 0) {
        document.documentElement.style.overflow = "";
        lenis?.start();
      }
    };
  }, [active]);
}

export function scrollToY(y, immediate = false) {
  lenis?.resize(); // the page may have grown since it last measured
  if (lenis && !immediate) lenis.scrollTo(y, { duration: 1.6, force: true });
  else if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
}

export function goTo(id, immediate) {
  const el = document.getElementById(id);
  if (!el) {
    navigate(pathTo(document.documentElement.lang, "") + (id === "home" ? "" : "#" + id)); // a home section, asked for from another page
    return;
  }
  scrollToY(id === "home" ? 0 : el.getBoundingClientRect().top + window.scrollY, immediate);
  history.replaceState(null, "", window.location.pathname + window.location.search + "#" + id);
}

/** Click handler for in-page links. */
export const go = (id) => (e) => {
  e?.preventDefault();
  goTo(id);
};

/** Scroll position for progress p through a tall section. */
export const yAt = (el, p) => el.getBoundingClientRect().top + window.scrollY + p * (el.offsetHeight - window.innerHeight);

/**
 * Runs `build(element)` inside a GSAP context whenever the scene is immersive,
 * and tears it down on unmount or language change.
 */
export function useScene(build, deps = []) {
  const ref = useRef(null);
  const { lang } = useT();
  const immersive = useImmersive();
  useEffect(() => {
    if (!immersive || !ref.current) return;
    let extra;
    const ctx = gsap.context(() => { extra = build(ref.current); }, ref);
    return () => {
      if (typeof extra === "function") extra();
      ctx.revert();
    };
  }, [lang, immersive, ...deps]);
  return ref;
}

/** Timeline scrubbed across a tall section that contains a sticky scene. */
export const sceneTimeline = (el, onUpdate) =>
  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: true, onUpdate: onUpdate && ((s) => onUpdate(s.progress)), onRefresh: onUpdate && ((s) => onUpdate(s.progress)) },
  });

/** Marks [data-line] and [data-rise] elements with data-in when they scroll into view. */
export function useReveals(ready, key) {
  useEffect(() => {
    if (!ready) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
        e.target.setAttribute("data-in", "");
        io.unobserve(e.target);
      }),
      { rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll("[data-line], [data-rise]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ready, key]);
}

/** Element leans toward the pointer. */
export function useMagnet(strength = 0.3) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const x = gsap.quickTo(el, "x", { duration: 0.6, ease: "power3" });
    const y = gsap.quickTo(el, "y", { duration: 0.6, ease: "power3" });
    const move = (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * strength);
      y((e.clientY - r.top - r.height / 2) * strength);
    };
    const leave = () => { x(0); y(0); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      gsap.killTweensOf(el);
    };
  }, [strength]);
  return ref;
}
