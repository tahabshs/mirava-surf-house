import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useLink } from "../router.jsx";
import { useImmersive } from "../lib/motion.js";

// Drawn on a 1600 x 900 sheet. Each view: centre x, centre y, height to show.
const VIEWS = {
  all: [1000, 455, 890],
  roof: [1080, 205, 300],
  rooms: [1080, 372, 230],
  cinema: [930, 522, 230],
  restaurant: [925, 672, 230],
  beauty: [1245, 672, 230],
};
const FLOORS = [["roof", "rooftop"], ["rooms", "rooms"], ["cinema", "experiences"], ["restaurant", "food"], ["beauty", "beauty"]];

/** Fits a view to the element, whatever its proportions. */
function frame(view, el) {
  const [cx, cy, h] = VIEWS[view];
  const ratio = el.clientWidth / Math.max(1, el.clientHeight);
  let height = h;
  let width = h * ratio;
  const least = view === "all" ? 760 : 380; // on a phone, show the whole room rather than a slice
  if (width < least) { width = least; height = width / ratio; }
  if (width > 1600) { width = 1600; height = width / ratio; }
  const x = Math.min(1600 - width, Math.max(0, (view === "all" && ratio < 1.2 ? 1080 : cx) - width / 2));
  const y = Math.min(900 - Math.min(height, 900), Math.max(0, cy - height / 2));
  return [x, y, width, height];
}

const Lamp = ({ x, y, drop = 26 }) => (
  <g>
    <circle cx={x} cy={y + drop + 8} r="58" fill="url(#h-glow)" />
    <path d={`M${x} ${y}v${drop}`} stroke="#5b3a22" strokeWidth="1.5" />
    <path d={`M${x - 13} ${y + drop + 12}q13 -22 26 0z`} fill="#c98a4b" />
  </g>
);
const Room = ({ x, y, w, wall }) => (
  <g>
    <rect x={x} y={y} width={w} height="142" fill={wall} />
    <rect x={x} y={y} width={w} height="142" fill="url(#h-shade)" />
    <rect x={x} y={y} width={w} height="12" fill="url(#h-reed)" />
    <rect x={x} y={y + 134} width={w} height="8" fill="#8c5a37" />
  </g>
);
const Arch = ({ x, base, w = 34, h = 74, fill }) => <path d={`M${x} ${base}v${-(h - w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z`} fill={fill} />;
const Person = ({ x, y, color, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><circle cy="-31" r="7" fill="#6b3f27" /><path d="M-10 0q-2-24 10-24t10 24z" fill={color} /></g>
);
const Bunk = ({ x }) => (
  <g>
    <path d={`M${x} 424v-104M${x + 88} 424v-104`} stroke="#8c5a37" strokeWidth="5" />
    {[352, 398].map((y, i) => <g key={y}><rect x={x} y={y} width="88" height="7" fill="#8c5a37" /><rect x={x + 3} y={y - 12} width="82" height="13" rx="5" fill="#fbf3e6" /><rect x={x + 3} y={y - 9} width="50" height="10" rx="4" fill={i ? "#f2703d" : "#1c7f72"} /></g>)}
  </g>
);
const Table = ({ x, top = 700 }) => (
  <g><rect x={x - 34} y={top} width="68" height="6" rx="3" fill="#7a4a28" /><path d={`M${x} ${top}v32`} stroke="#7a4a28" strokeWidth="5" /><path d={`M${x - 20} ${top}q8 -14 16 0zM${x + 6} ${top}q7 -10 14 0z`} fill="#f2703d" /></g>
);

/** The house cut open: what happens on each floor, taken from the project description. */
export default function House({ view = "all", className = "" }) {
  const svg = useRef(null);
  const immersive = useImmersive();
  const box = useRef(null);
  useEffect(() => {
    const el = svg.current;
    const set = (b) => { box.current = b; el.setAttribute("viewBox", b.map((n) => n.toFixed(1)).join(" ")); };
    const target = frame(view, el);
    let tween;
    if (!immersive) set(target);
    else {
      const from = { ...(box.current || frame("all", el)) };
      const s = { t: 0 };
      tween = gsap.to(s, { t: 1, duration: 1.5, delay: box.current ? 0 : 0.45, ease: "power3.inOut", onUpdate: () => set(target.map((v, i) => from[i] + (v - from[i]) * s.t)) });
      if (!box.current) set(Object.values(from));
    }
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; tween?.kill(); set(frame(view, el)); } });
    ro.observe(el);
    return () => { tween?.kill(); ro.disconnect(); };
  }, [view, immersive]);

  return (
    <svg ref={svg} aria-hidden="true" preserveAspectRatio="xMidYMid slice" className={className}>
      <defs>
        <linearGradient id="h-sky" x2="0" y2="1"><stop offset="0" stopColor="#f6c99b" /><stop offset=".55" stopColor="#ffb071" /><stop offset="1" stopColor="#f2703d" /></linearGradient>
        <linearGradient id="h-shade" x2="0" y2="1"><stop offset="0" stopColor="#3b1c0c" stopOpacity=".34" /><stop offset=".5" stopColor="#3b1c0c" stopOpacity="0" /></linearGradient>
        <radialGradient id="h-glow"><stop stopColor="#fff0c9" stopOpacity=".95" /><stop offset="1" stopColor="#ffd9a0" stopOpacity="0" /></radialGradient>
        <pattern id="h-reed" width="7" height="12" patternUnits="userSpaceOnUse"><path d="M0 0h7v12H0z" fill="#a87443" /><path d="M1.5 0v12M5 0v12" stroke="#d9a566" strokeWidth="1.4" /></pattern>
      </defs>
      <path d="M0 0h1600v900H0z" fill="url(#h-sky)" />
      <circle cx="330" cy="500" r="92" fill="#ffe9c9" />
      <path d="M0 548h1600v352H0z" fill="#17695f" />
      {[575, 606, 646].map((y, i) => <path key={y} d={`M0 ${y}q40-${10 + i * 3} 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0`} fill="none" stroke="#e8f2ee" strokeOpacity={0.55 - i * 0.12} strokeWidth={2 + i} />)}
      <path d="M0 900V806C190 790 330 800 470 772s180-28 270-30h860v158z" fill="#9c4124" />
      <path d="M0 900v-52c240-12 420 10 640-24s520-62 960-52v128z" fill="#7a2f1a" />
      {[[560, 756, 1], [640, 748, 0.75], [1490, 744, 1.1]].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`} stroke="#1c7f72" strokeWidth="7" strokeLinecap="round" fill="none"><path d="M0 0v-46M0-26q-20 0-20-20M0-16q20 0 20-24" /></g>
      ))}

      {/* the shell */}
      <path d="M752 742V286h656v456z" fill="#efe0c9" />
      <path d="M744 276h672v14H744z" fill="#c98f67" />
      <path d="M744 276v-34h14v34zM1402 276v-34h14v34z" fill="#efe0c9" />

      {/* second floor: rooms */}
      <Room x={764} y={294} w={380} wall="#e3b48d" />
      <Room x={1152} y={294} w={244} wall="#d9a07a" />
      <Bunk x={784} /><Bunk x={892} /><Bunk x={1000} />
      <Arch x={1104} base={428} fill="#1c7f72" />
      <Lamp x={980} y={306} drop={10} /><Lamp x={1270} y={306} drop={14} />
      <path d="M1206 428v-40h130v40z" fill="#8c5a37" /><rect x="1210" y="376" width="122" height="26" rx="9" fill="#fbf3e6" /><rect x="1210" y="388" width="122" height="22" rx="6" fill="#063b47" /><rect x="1216" y="370" width="36" height="16" rx="7" fill="#fff" />
      <Arch x={1354} base={428} w={30} fill="#1c7f72" />

      {/* first floor: cinema, boards on the landing */}
      <Room x={764} y={444} w={420} wall="#4a2a2c" />
      <Room x={1192} y={444} w={204} wall="#e3b48d" />
      <path d="M786 470h132v78H786z" fill="#e8f2ee" />
      <path d="M791 475h122v68H791z" fill="#1c7f72" /><path d="M791 520c30-34 62-32 122-12v35H791z" fill="#063b47" /><path d="M806 520c14-20 34-26 52-22-14 4-20 14-20 26z" fill="#e8f2ee" />
      <path d="M918 474l216-12v10L918 544z" fill="#ffe9c9" opacity=".2" /><rect x="1128" y="458" width="26" height="14" rx="3" fill="#e8f2ee" />
      {[960, 1010, 1060, 1110].map((x, i) => <g key={x}><path d={`M${x - 20} 578v-26q20-14 40 0v26z`} fill="#9c4124" /><circle cx={x} cy={i % 2 ? 537 : 540} r="9" fill="#2a1512" /></g>)}
      {[["#ffb071", 1222], ["#e8f2ee", 1252], ["#f2703d", 1282]].map(([c, x]) => <path key={x} d={`M${x} 578q-13-52 0-104q13 52 0 104z`} fill={c} stroke="#04222b" strokeWidth="1.5" />)}
      <Arch x={1328} base={578} w={40} h={84} fill="#063b47" /><Lamp x={1300} y={456} drop={8} />

      {/* ground floor: restaurant, beauty */}
      <Room x={764} y={594} w={330} wall="#dba074" />
      <Room x={1102} y={594} w={294} wall="#eccdb0" />
      <Lamp x={850} y={606} /><Lamp x={940} y={606} /><Lamp x={1030} y={606} />
      <Table x={850} /><Table x={1000} />
      <Person x={806} y={728} color="#063b47" /><Person x={896} y={728} color="#1c7f72" /><Person x={952} y={728} color="#f2703d" /><Person x={1046} y={728} color="#04222b" />
      <Lamp x={1180} y={606} drop={16} /><Lamp x={1316} y={606} drop={16} />
      <circle cx="1180" cy="660" r="25" fill="#fbf3e6" stroke="#8c5a37" strokeWidth="5" /><circle cx="1316" cy="660" r="25" fill="#fbf3e6" stroke="#8c5a37" strokeWidth="5" />
      <Person x={1180} y={728} color="#1c7f72" /><path d="M1160 728h40v-14h-40z" fill="#7a4a28" />
      <path d="M1262 728v-16h112v16z" fill="#7a4a28" /><rect x="1266" y="700" width="104" height="13" rx="6" fill="#fbf3e6" /><circle cx="1280" cy="694" r="9" fill="#6b3f27" /><rect x="1290" y="690" width="70" height="13" rx="6" fill="#1c7f72" />
      <Arch x={1228} base={728} w={28} h={64} fill="#9c4124" />

      {/* rooftop */}
      <path d="M764 276V126M1396 276V126" stroke="#7a4a28" strokeWidth="6" />
      <path d="M764 130Q1080 236 1396 130" fill="none" stroke="#04222b" strokeWidth="1.5" />
      {Array.from({ length: 13 }, (_, i) => { const t = (i + 0.5) / 13; return <g key={i}><circle cx={764 + t * 632} cy={138 + 4 * 53 * t * (1 - t)} r="16" fill="url(#h-glow)" /><circle cx={764 + t * 632} cy={138 + 4 * 53 * t * (1 - t)} r="4.5" fill="#fff3d6" /></g>; })}
      <path d="M1210 276v-34h142v34z" fill="#fbf3e6" /><path d="M1210 242h142v9h-142z" fill="#9c4124" />
      {[1228, 1262, 1296, 1330].map((x, i) => <path key={x} d={`M${x - 13} 242q13-${i % 2 ? 30 : 20} 26 0z`} fill={i % 2 ? "#c98a4b" : "#1c7f72"} />)}
      <Person x={860} y={276} color="#04222b" /><path d="M868 246q22-14 26 6t-22 12z" fill="#c98a4b" /><path d="M886 250l30-22" stroke="#7a4a28" strokeWidth="4" />
      <Person x={960} y={276} color="#063b47" /><Person x={1000} y={276} color="#9c4124" s={0.94} /><Person x={1062} y={276} color="#1c7f72" /><Person x={1150} y={276} color="#04222b" s={0.96} />
      <path d="M1034 276q-6-20 14-20h44q16 0 12 20z" fill="#f2703d" opacity=".9" />
    </svg>
  );
}

const FloorLink = ({ id, page, label, active, onLook }) => (
  <a {...useLink(page)} aria-current={active ? "page" : undefined} onPointerEnter={() => onLook(id)} onFocus={() => onLook(id)} className="link block w-fit py-1.5 aria-[current]:font-bold">{label}</a>
);

/** The drawing with its floors as links. Pointing at a floor moves the camera there. */
export function HouseTour({ here, copy }) {
  const [view, setView] = useState(here);
  return (
    <div onPointerLeave={() => setView(here)}>
      <House view={view} className="block h-[52svh] min-h-[300px] w-full md:h-[64svh]" />
      <div className="gutter flex flex-wrap items-baseline justify-between gap-x-10 gap-y-3 pt-4">
        <nav aria-label={copy.floorsLabel}>
          <ul className="flex flex-wrap gap-x-7">
            {FLOORS.map(([id, page]) => <li key={id}><FloorLink id={id} page={page} label={copy.floors[id]} active={id === here} onLook={setView} /></li>)}
          </ul>
        </nav>
        <p className="text-sm">{copy.drawing}</p>
      </div>
    </div>
  );
}
