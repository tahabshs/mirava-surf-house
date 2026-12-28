import { lerp } from "../lib/math.js";

/**
 * Board outlines. Every number is relative to board length.
 * nose/tail: superellipse exponents (higher first value = fuller curve).
 */
export const SHAPES = [
  { scale: 1, half: 0.105, wide: 0.52, nose: [2.5, 1.9], tail: [2.3, 1.7], tailW: 0.3, thick: 0.0135, noseRocker: 0.05, tailRocker: 0.026 },
  { scale: 0.82, half: 0.123, wide: 0.54, nose: [2.1, 1.55], tail: [2.2, 1.6], tailW: 0.26, thick: 0.0155, noseRocker: 0.056, tailRocker: 0.026 },
  { scale: 0.66, half: 0.132, wide: 0.48, nose: [1.75, 1.12], tail: [2.1, 1.5], tailW: 0.42, thick: 0.0165, noseRocker: 0.07, tailRocker: 0.032 },
];

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : lerp(a, b, t));

/** Blend of neighbouring shapes for a fractional index such as 0.4. */
export function shapeAt(index) {
  const i = Math.min(SHAPES.length - 2, Math.max(0, Math.floor(index)));
  const t = Math.min(1, Math.max(0, index - i));
  const [a, b] = [SHAPES[i], SHAPES[i + 1]];
  return Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]));
}

/** Half-width of the outline at t (0 = tail, 1 = nose). */
export function halfWidth(s, t) {
  if (t >= s.wide) {
    const u = (t - s.wide) / (1 - s.wide);
    return s.half * Math.pow(Math.max(0, 1 - Math.pow(u, s.nose[0])), 1 / s.nose[1]);
  }
  const u = (s.wide - t) / s.wide;
  const body = Math.pow(Math.max(0, 1 - Math.pow(u, s.tail[0])), 1 / s.tail[1]);
  const cap = Math.sqrt(Math.min(1, t / 0.018)); // rounds the tail block off
  return s.half * (s.tailW + (1 - s.tailW) * body) * cap;
}

export const rocker = (s, t) =>
  s.noseRocker * Math.pow(Math.max(0, (t - 0.42) / 0.58), 2.4) +
  s.tailRocker * Math.pow(Math.max(0, (0.42 - t) / 0.42), 2.2);

export const thickness = (s, t) =>
  s.thick * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.9))), 0.45);

/** Outline as an SVG path in a 100-unit-long box, for the non-WebGL version. */
export function outlinePath(index, steps = 60) {
  const s = SHAPES[index];
  const side = (sign) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / steps);
      return `${(sign * halfWidth(s, t) * 100).toFixed(2)} ${(100 - t * 100).toFixed(2)}`;
    });
  return `M${side(1).join("L")}L${side(-1).reverse().join("L")}Z`;
}
