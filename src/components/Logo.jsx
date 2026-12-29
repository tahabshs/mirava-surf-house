import { useT } from "../i18n/index.jsx";
import { site, words } from "../lib/site.js";

/** The logo from the settings: "mark" is the emblem, "word" the name as a picture. Without one, the name is written. */
export function Logo({ kind = "word", className = "", ...rest }) {
  const { lang } = useT();
  const { house, houseFull } = words(lang);
  const src = kind === "mark" ? site.property.logoMark : site.property.logoWord;
  if (!src) return <span className={`display block whitespace-nowrap !leading-none ${className}`}>{house}</span>;
  return <img src={src} alt={houseFull} className={className} {...rest} />;
}
