import { clamp, lerp, smooth } from "../lib/math.js";

/**
 * The board's route down the page.
 * Each stop is tied to a section:
 *   p - progress through a tall section with a sticky scene (0..1)
 *   v - scroll position where the section's top sits v viewport-heights from the top
 * Pose: x/y in viewport fractions from centre, len in viewport heights, rotations in radians.
 * `tall` overrides values on portrait screens, and `fit` names a section with a place kept free for the board: see fitted().
 */
const T = Math.PI * 2;
const STOPS = [
  { on: "home", p: 0.24, x: 0.3, y: 1.15, len: 0.8, rx: -0.5, ry: 0.7, rz: 2.7, tall: { x: 0.15 } },
  { on: "home", p: 0.46, x: 0.34, y: -0.02, len: 0.76, rx: 0.45, ry: -0.5, rz: 2.25, tall: { x: 0.18, y: 0.2, len: 0.5 } },
  { on: "home", p: 0.72, x: 0.33, y: 0, len: 0.8, rx: -0.35, ry: 0.75, rz: 0.75, tall: { x: 0.16, y: 0.22, len: 0.52 } },
  { on: "home", p: 0.95, x: 0.2, y: 0, len: 0.86, rx: 0.05, ry: T - 0.45, rz: 0.1, tall: { x: 0, len: 0.62 } },
  { on: "report", v: 0.05, x: 0.35, y: 0.1, len: 0.66, rx: 0.15, ry: T - 0.5, rz: -0.32, tall: { x: 0.33, y: 0.29, len: 0.3 } },
  { on: "surf", v: 0.55, x: 0.8, y: 0.35, len: 0.6, rx: 0.2, ry: T - 0.8, rz: -0.9 },
  { on: "boards", v: 0.95, x: 0, y: -1.1, len: 0.78, rx: 0, ry: T * 2 - 1.4, rz: 0, tall: { y: -0.9, len: 0.45 } },
  { on: "boards", v: 0, x: 0, y: -0.02, len: 0.78, rx: 0, ry: T * 2, rz: 0, tall: { y: 0.07, len: 0.45, fit: true } },
  { on: "boards", p: 1, x: 0, y: -0.02, len: 0.78, rx: 0, ry: T * 2, rz: 0, tall: { y: 0.07, len: 0.45, fit: true } },
  { on: "stay", v: 0.35, x: 0, y: -0.12, len: 0.8, rx: 0.05, ry: T * 2 + 0.3, rz: 0.1, tall: { x: 0.36, y: 0.3, len: 0.5 } },
  { on: "stay", v: -0.35, x: 0, y: 0.02, len: 0.84, rx: 0.05, ry: T * 2 - 0.35, rz: -0.06, tall: { x: 0.8, y: 0.4, len: 0.5 } },
  { on: "experiences", v: 0.6, x: 0, y: 1.2, len: 0.8, rx: 0.4, ry: T * 2.5, rz: 0.2 },
  // waits off screen through the evening and the gallery
  { on: "life", v: 0.5, x: 1.6, y: 1.3, len: 0.8, rx: 0.4, ry: T * 2.5, rz: 0.2 },
  { on: "location", v: 0.2, x: 1.6, y: -1.2, len: 0.9, rx: 0.2, ry: T * 2 - 1.2, rz: -0.9 },
  { on: "contact", v: 0.95, x: 0.42, y: -1.1, len: 0.9, rx: 0.2, ry: T * 2 - 1.2, rz: -0.9, tall: { x: 0.3, len: 0.5 } },
  { on: "contact", v: 0.05, x: 0.4, y: 0.1, len: 1.05, rx: 0.2, ry: T * 3 - 0.35, rz: -0.32, tall: { x: 0.45, y: -0.04, len: 0.42 } },
  { on: "contact", v: -0.9, x: 0.34, y: 0.9, len: 1.05, rx: 0.4, ry: T * 3 + 0.2, rz: -0.6 },
];
const KEYS = ["x", "y", "len", "rx", "ry", "rz"];

const WIDTH = 0.24; // of its length, with a little air
/**
 * Phones differ a lot in height, and the text takes what it needs. The board gets the rest: as long as it may be,
 * leaning only as far as it must to stay clear of the words. `view` is the size of the canvas.
 */
function fitted(section, pose, view) {
  const room = section.querySelector("[data-board-room]")?.getBoundingClientRect();
  if (!room?.height) return pose;
  const top = room.top - section.querySelector(".scene").getBoundingClientRect().top;
  let best = { len: 0, rz: 0 };
  for (let rz = 0; rz < 1.35 && best.len < pose.len; rz += 0.05) {
    const [up, side] = [Math.cos(rz), Math.sin(rz)];
    const len = Math.min(pose.len, (room.height * 0.94) / (up + WIDTH * side) / view.h, room.width / (side + WIDTH * up) / view.h);
    if (len > best.len) best = { len, rz };
  }
  return { ...pose, len: best.len, rz: -best.rz, y: 0.5 - (top + room.height / 2) / view.h };
}

export function resolveJourney(view) {
  const vh = window.innerHeight;
  const tall = window.innerWidth < window.innerHeight;
  const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
  const stops = [];
  for (const s of STOPS) {
    const el = document.getElementById(s.on);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const top = r.top + window.scrollY;
    let pose = { ...s, ...(tall ? s.tall : null) };
    if (pose.fit) pose = fitted(el, pose, view);
    stops.push({
      at: s.p !== undefined ? top + s.p * (r.height - vh) : top - s.v * vh,
      ...Object.fromEntries(KEYS.map((k) => [k, pose[k]])),
      x: pose.x * rtl,
      rz: pose.rz * rtl,
    });
  }
  return stops.sort((a, b) => a.at - b.at);
}

/** Pose for a scroll position, written into `out` to avoid per-frame garbage. */
export function poseAt(stops, scroll, out) {
  if (!stops.length) return null;
  let i = 0;
  while (i < stops.length - 2 && scroll > stops[i + 1].at) i++;
  const a = stops[i];
  const b = stops[i + 1] || a;
  const t = smooth(clamp((scroll - a.at) / Math.max(1, b.at - a.at)));
  for (const k of KEYS) out[k] = lerp(a[k], b[k], t);
  return out;
}
