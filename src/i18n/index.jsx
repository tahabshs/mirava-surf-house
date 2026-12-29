import { createContext, useContext, useLayoutEffect, useMemo, useState } from "react";
import { content } from "./content.js";
import { site, withTexts } from "../lib/site.js";
import { parsePath, pathTo } from "../../shared/pages.js";

const Ctx = createContext(null);
export const useT = () => useContext(Ctx);

const { languages } = site.property;
const langInPath = () => { const { lang } = parsePath(window.location.pathname); return languages.includes(lang) ? lang : null; };
/** The address decides. Without a language in it: saved choice, then the browser's, then the main one of the house. */
function initialLang() {
  if (langInPath()) return langInPath();
  try {
    const saved = localStorage.getItem("lang");
    if (languages.includes(saved)) return saved;
  } catch { /* storage unavailable */ }
  const browser = (navigator.language || "en").slice(0, 2);
  return languages.includes(browser) ? browser : languages[0];
}

export function LangProvider({ children }) {
  const [lang, setState] = useState(() => {
    const first = initialLang();
    const { page } = parsePath(window.location.pathname);
    if (!langInPath() && page !== "admin") history.replaceState(null, "", pathTo(first, page ?? window.location.pathname.slice(1)) + window.location.search + window.location.hash);
    return first;
  });
  // layout effect: direction must be right before scroll scenes measure the page
  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("lang", lang); } catch { /* ignore */ }
  }, [lang]);
  // Back and forward may land on another language.
  useLayoutEffect(() => {
    const on = () => setState((old) => langInPath() || old);
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  const value = useMemo(() => ({
    lang,
    t: withTexts(content[lang], lang),
    /** Same page, other language. */
    setLang: (l) => {
      const { page } = parsePath(window.location.pathname);
      if (page !== "admin") history.replaceState(null, "", pathTo(l, page || "") + window.location.search + window.location.hash);
      setState(l);
    },
  }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
