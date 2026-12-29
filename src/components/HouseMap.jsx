import { useState } from "react";
import { MapPin } from "lucide-react";
import { useT } from "../i18n/index.jsx";
import { words } from "../lib/site.js";
import { mapsEmbed } from "../config/site.js";

/** Depth lines of a sea chart, from the shore outwards. */
const DEPTHS = [0, 46, 104, 176, 262];

/** Google learns about a visitor only when that visitor asks for the map. Until then: a sea chart of our own. */
export default function HouseMap({ className = "" }) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const [show, note] = t.loc.map;
  if (open) return <iframe ref={(el) => el?.focus()} title={t.loc.addr} src={mapsEmbed} referrerPolicy="no-referrer-when-downgrade" className={`border-0 bg-petrol ${className}`} />;
  return (
    <div className={`relative grid place-items-center overflow-hidden bg-petrol text-foam ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 800 460" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <path d="M800 0H560C520 70 610 120 574 196s-96 88-62 158 40 66 34 106H800z" fill="#ffb071" />
        {DEPTHS.map((x, i) => <path key={x} d={`M${560 - x} 0C${520 - x * 0.9} 70 ${610 - x * 1.1} 120 ${574 - x} 196s-96 88-62 158 40 66 34 106`} fill="none" stroke="#e8f2ee" strokeOpacity={0.5 - i * 0.09} strokeWidth={i ? 1.2 : 3} strokeDasharray={i > 2 ? "3 7" : undefined} />)}
      </svg>
      <div className="relative m-5 max-w-xs bg-ink px-7 py-8 text-center">
        <MapPin aria-hidden="true" className="mx-auto text-sun" />
        <p className="display h-md mt-3">{words(lang).place}</p>
        <button type="button" onClick={() => setOpen(true)} className="btn mt-6 text-ink" style={{ "--btn": "#ffb071", "--btn-hover": "#e8f2ee" }}>{show}</button>
        <p className="mt-4 text-sm text-foam/85">{note}</p>
      </div>
    </div>
  );
}
