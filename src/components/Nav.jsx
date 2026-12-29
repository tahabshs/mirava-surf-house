import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { goTo, go, useScrollLock } from "../lib/motion.js";
import { navigate, useLink } from "../router.jsx";
import { pathTo } from "../../shared/pages.js";
import { clamp } from "../lib/math.js";
import { site, words } from "../lib/site.js";
import { Logo } from "./Logo.jsx";
import { Button } from "./ui.jsx";

const IDS = ["surf", "boards", "stay", "experiences", "gallery", "contact"];
/** Pages beyond the home page, listed in the phone menu and the footer. */
export const MORE = ["rooms", "surf", "experiences", "food", "beauty", "rooftop", "farm", "groups", "info"];

export function LangSwitch({ className = "" }) {
  const { lang, setLang } = useT();
  const names = { en: "English", fr: "Français" };
  const { languages } = site.property;
  if (languages.length < 2) return null;
  return (
    <div className={`flex items-center text-sm ${className}`} role="group" aria-label="Language">
      {languages.map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} lang={l}
          className={`grid h-10 min-w-9 place-items-center px-1.5 transition-colors ${lang === l ? "font-bold text-sun" : "text-foam/75 hover:text-foam"}`}>
          {l === "ar" ? "عربي" : <span>{l.toUpperCase()}<span className="sr-only"> {names[l]}</span></span>}
        </button>
      ))}
    </div>
  );
}

/** The day in miniature: the sun crosses the arc as you scroll, and the moon takes over at night. */
function SunDial() {
  const disc = useRef(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = clamp(window.scrollY / Math.max(1, max));
      const a = Math.PI * (1 - p);
      disc.current?.setAttribute("transform", `translate(${28 + Math.cos(a) * 22} ${27 - Math.sin(a) * 20})`);
      disc.current?.setAttribute("fill", p > 0.7 ? "#e8f2ee" : "#ffb071");
    };
    const on = () => { raf ||= requestAnimationFrame(draw); };
    draw();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <svg aria-hidden="true" width="56" height="34" viewBox="0 0 56 34" className="hidden xl:block">
      <path d="M6 27a22 20 0 0 1 44 0" fill="none" stroke="currentColor" strokeOpacity=".4" strokeDasharray="1.5 4" strokeLinecap="round" />
      <path d="M0 27.5h56" stroke="currentColor" strokeOpacity=".55" />
      <circle ref={disc} r="4.5" />
    </svg>
  );
}

/** `page` is empty on the home page, where the bar starts transparent over the film. */
export default function Nav({ page = "" }) {
  const { t, lang } = useT();
  const book = useLink("book");
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const toggle = useRef(null);
  useScrollLock(open);

  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      setSolid(window.scrollY > window.innerHeight * 0.35);
      const mid = window.innerHeight / 2;
      const current = [...document.querySelectorAll("main > section[id]")].findLast((s) => s.getBoundingClientRect().top <= mid);
      setActive(current?.id ?? "");
    };
    const on = () => { raf ||= requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const k = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    const wide = window.matchMedia("(min-width: 1024px)");
    const close = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", k);
    wide.addEventListener("change", close);
    return () => { window.removeEventListener("keydown", k); wide.removeEventListener("change", close); };
  }, [open]);

  const fromMenu = (id) => (e) => {
    e.preventDefault();
    setOpen(false);
    setTimeout(() => goTo(id), 60); // let the scroll lock release first
  };

  return (
    <>
      <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${solid || open || page ? "bg-ink" : ""}`}>
        <nav aria-label="Main" className="gutter flex h-[72px] items-center justify-between gap-6">
          <a href="#home" onClick={open ? fromMenu("home") : go("home")} aria-label={words(lang).houseFull} className="flex items-center gap-3">
            {site.property.logoMark && <Logo kind="mark" className="h-9 w-auto" />}
            <Logo className={`h-7 w-auto text-2xl ${site.property.logoMark ? "max-sm:hidden" : ""}`} />
          </a>
          <ul className="hidden items-center gap-7 lg:flex">
            {IDS.map((id) => (
              <li key={id}>
                <a href={"#" + id} onClick={go(id)} aria-current={active === id ? "true" : undefined}
                  className="group relative block py-2 text-[15px] font-medium">
                  {t.nav[id]}
                  <svg aria-hidden="true" viewBox="0 0 40 6" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-1.5 w-full text-sun">
                    <path d="M0 3q5-4 10 0t10 0 10 0 10 0" fill="none" stroke="currentColor" strokeWidth="1.6" pathLength="1" strokeDasharray="1 1.2"
                      className={`transition-[stroke-dashoffset] duration-500 group-hover:[stroke-dashoffset:0] ${active === id ? "[stroke-dashoffset:0]" : "[stroke-dashoffset:1.1]"}`} />
                  </svg>
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-4">
            {!page && <SunDial />}
            <LangSwitch className="hidden lg:flex" />
            {page !== "book" && <Button {...book} className="!px-5 !py-2.5 text-sm">{t.nav.book}</Button>}
            <button ref={toggle} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t.close : t.menu} className="-me-2 grid h-11 w-11 place-items-center lg:hidden">
              {open ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </nav>
      </header>
      <div id="mobile-menu" inert={open ? undefined : ""} className={`gutter fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto bg-ink pb-8 pt-28 transition-[clip-path] duration-700 ease-swell lg:hidden ${open ? "[clip-path:ellipse(150%_120%_at_50%_0%)]" : "[clip-path:ellipse(150%_0%_at_50%_0%)]"}`}>
        <ul className="space-y-1">
          {IDS.map((id) => (
            <li key={id}><a href={"#" + id} onClick={fromMenu(id)} className="display block py-1.5 text-3xl">{t.nav[id]}</a></li>
          ))}
        </ul>
        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-foam/85">
          {MORE.map((p) => (
            <li key={p}>
              <a href={pathTo(lang, p)} onClick={(e) => { e.preventDefault(); setOpen(false); navigate(pathTo(lang, p)); }} aria-current={page === p ? "page" : undefined} className="inline-block py-1.5 aria-[current]:text-sun">{t.pages[p]}</a>
            </li>
          ))}
        </ul>
        <LangSwitch className="-ms-1.5 mt-8 text-base" />
      </div>
    </>
  );
}
