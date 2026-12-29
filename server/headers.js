// What a browser may load, send and show on our pages.
import { createHash } from "node:crypto";
import { ApiError } from "./bookings.js";
import { env } from "./env.js";

/** Scripts written inside the page template are allowed one by one, by their exact content. */
export const inlineScripts = (html) =>
  [...html.matchAll(/<script(?![^>]*\ssrc=)(?![^>]*type="application\/)[^>]*>([\s\S]*?)<\/script>/g)].map(([, body]) => `'sha256-${createHash("sha256").update(body).digest("base64")}'`);

export const isHttps = (req) => req.secure || env.siteUrl.startsWith("https:");

export function securityHeaders(scripts = []) {
  const policy = [
    "default-src 'self'", ["script-src 'self'", ...scripts].join(" "),
    "style-src 'self' 'unsafe-inline'", // back-office previews of e-mails carry their own styles
    "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'",
    "frame-src https://www.google.com", // the map
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ];
  return (req, res, next) => {
    res.set({
      "Content-Security-Policy": [...policy, ...(isHttps(req) ? ["upgrade-insecure-requests"] : [])].join("; "),
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "Referrer-Policy": "strict-origin-when-cross-origin", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
      "Cross-Origin-Opener-Policy": "same-origin",
      ...(isHttps(req) && { "Strict-Transport-Security": "max-age=31536000" }),
    });
    next();
  };
}

/** A page of another site must not be able to send orders here with a visitor's session. */
export function sameOrigin(req, _res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin === undefined) return req.get("sec-fetch-site") === "cross-site" ? next(new ApiError("origin", 403)) : next();
  const host = URL.canParse(origin) ? new URL(origin).host : null;
  const ours = env.siteUrl && URL.canParse(env.siteUrl) ? new URL(env.siteUrl).host : null;
  return next(host && (host === req.get("host") || host === ours) ? undefined : new ApiError("origin", 403));
}
