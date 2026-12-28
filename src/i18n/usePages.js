import { useMemo } from "react";
import { pages } from "./pages.js";
import { useT } from "./index.jsx";
import { site, withTexts } from "../lib/site.js";

/** Copy of the inner pages in the current language, with back-office edits applied. */
export function usePages() {
  const { lang } = useT();
  return useMemo(() => withTexts(pages[lang], site.texts[lang], "inner"), [lang]);
}
/** Replaces {words} in a sentence. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m);
