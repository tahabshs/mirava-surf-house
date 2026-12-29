// How often one visitor may call the server.
import { isIPv4 } from "node:net";
import { ApiError } from "./bookings.js";

/** One person usually owns a whole /64 block of IPv6 addresses, so that block counts as one visitor. */
export function visitorOf(address = "") {
  const ip = address.replace(/^::ffff:(?=\d+\.)/i, "").replace(/%.*$/, "");
  if (isIPv4(ip)) return ip;
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}

/** At most `max` calls per visitor in a sliding window. Kept in memory: these limits protect the server, not a secret. */
export function limit(max, minutes) {
  const seen = new Map();
  const span = minutes * 6e4;
  setInterval(() => { for (const [who, times] of seen) if (times.at(-1) < Date.now() - span) seen.delete(who); }, 6e4).unref();
  return (req, _res, next) => {
    const who = visitorOf(req.ip);
    const recent = (seen.get(who) || []).filter((t) => t > Date.now() - span);
    if (recent.length >= max) throw new ApiError("too_many", 429);
    seen.set(who, [...recent, Date.now()]);
    next();
  };
}
