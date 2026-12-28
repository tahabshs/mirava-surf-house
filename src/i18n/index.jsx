import { createContext, useContext, useLayoutEffect, useMemo, useState } from "react";
import { content } from "./content.js";

const Ctx = createContext(null);
export const useT = () => useContext(Ctx);

/** Saved choice first, then the browser's language, then English. */
function initialLang() {
  try {
    const saved = localStorage.getItem("lang");
    if (content[saved]) return saved;
  } catch { /* storage unavailable */ }
  const browser = (navigator.language || "en").slice(0, 2);
  return content[browser] ? browser : "en";
}

export function LangProvider({ children }) {
  const [lang, setLang] = useState(initialLang);
  // layout effect: direction must be right before scroll scenes measure the page
  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("lang", lang); } catch { /* ignore */ }
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang, t: content[lang] }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
