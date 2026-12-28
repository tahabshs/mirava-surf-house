import { useEffect, useRef, useSyncExternalStore } from "react";
import gsap from "gsap";
import { parsePath, pathTo } from "../shared/pages.js";
import { useT } from "./i18n/index.jsx";

const listeners = new Set();
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
const tell = () => listeners.forEach((f) => f());
const snapshot = () => window.location.pathname + window.location.search;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", tell);
  history.scrollRestoration = "auto";
}

/** Current { lang, page }. Re-renders on every navigation. */
export function useRoute() {
  useSyncExternalStore(subscribe, snapshot);
  return parsePath(window.location.pathname);
}

let cover = null; // set by <Tide>; resolves once the water hides the page
/** Moves to another address. The tide rises over the old page and falls from the new one. */
export async function navigate(to, { replace = false, plain = false } = {}) {
  const samePage = new URL(to, window.location.href).pathname === window.location.pathname;
  const uncover = !plain && !samePage && cover ? await cover() : null;
  history[replace ? "replaceState" : "pushState"](null, "", to);
  tell();
  if (!samePage) window.scrollTo(0, 0);
  uncover?.();
}

/** In-site link. `to` is a page name from shared/pages.js, optionally with a query. */
export function useLink(to) {
  const { lang } = useT();
  const [page, query] = to.split("?");
  const href = pathTo(lang, page) + (query ? "?" + query : "");
  return {
    href,
    onClick: (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(href);
    },
  };
}
export function Link({ to, onClick, children, ...rest }) {
  const link = useLink(to);
  return <a {...rest} href={link.href} onClick={(e) => { onClick?.(e); link.onClick(e); }}>{children}</a>;
}

const PATHS = {
  below: "M0 100V100C200 100 300 100 500 100S800 100 1000 100V100z",
  rising: "M0 100V46C200 18 300 74 500 46S800 18 1000 46V100z",
  full: "M0 100V0C200 0 300 0 500 0S800 0 1000 0V100z",
};
const DROP = {
  full: "M0 0V100C200 100 300 100 500 100S800 100 1000 100V0z",
  falling: "M0 0V46C200 18 300 74 500 46S800 18 1000 46V0z",
  above: "M0 0V0C200 0 300 0 500 0S800 0 1000 0V0z",
};
/** The page transition: water, never slower than the visitor. */
export function Tide() {
  const svg = useRef(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const path = svg.current.firstChild;
    const state = { t: 0 };
    const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);
    const draw = (from, mid, to) => {
      const [a, b, c] = [numbers(from), numbers(mid), numbers(to)];
      const t = state.t;
      const v = a.map((_, i) => (t < 0.5 ? a[i] + (b[i] - a[i]) * t * 2 : b[i] + (c[i] - b[i]) * (t * 2 - 1)));
      let i = 0;
      path.setAttribute("d", from.replace(/-?\d+(\.\d+)?/g, () => v[i++].toFixed(1)));
    };
    const play = (frames, ease) =>
      new Promise((done) => {
        gsap.killTweensOf(state);
        gsap.fromTo(state, { t: 0 }, { t: 1, duration: 0.5, ease, onUpdate: () => draw(...frames), onComplete: done, onInterrupt: done });
      });
    cover = async () => {
      svg.current.style.visibility = "visible";
      await play([PATHS.below, PATHS.rising, PATHS.full], "power2.in");
      return () =>
        requestAnimationFrame(() => requestAnimationFrame(async () => {
          await play([DROP.full, DROP.falling, DROP.above], "power2.out");
          if (svg.current) svg.current.style.visibility = "hidden";
        }));
    };
    return () => { cover = null; };
  }, []);
  return (
    <svg ref={svg} aria-hidden="true" viewBox="0 0 1000 100" preserveAspectRatio="none" className="pointer-events-none fixed inset-0 z-[90] h-full w-full fill-petrol" style={{ visibility: "hidden" }}>
      <path d={PATHS.below} />
    </svg>
  );
}
