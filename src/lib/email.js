import { SITE } from "../config/site.js";
import { api, site } from "./site.js";

const ENDPOINT = "https://formsubmit.co/ajax/";
export const canEmail = site.online || Boolean(SITE.contactEmail);

/** FormSubmit: free delivery to the house inbox, no account. */
async function sendWithFormSubmit({ subject, replyTo, fields, trap }) {
  const r = await fetch(ENDPOINT + encodeURIComponent(SITE.contactEmail), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...fields, _subject: subject, _replyto: replyTo, _template: "table", _honey: trap }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || String(body.success) !== "true") throw new Error(body.message || `E-mail service answered ${r.status}`);
}

/**
 * Delivers a form. The server keeps a copy in the back office and e-mails it when it has a mail
 * account; otherwise FormSubmit does the e-mail. Resolves once the message is safe in at least one place.
 */
export async function sendEmail({ subject, replyTo, fields, trap = "" }) {
  let kept = null;
  if (site.online) kept = await api("/message", { body: { subject, email: replyTo, fields, trap } }).catch(() => null);
  if (kept?.emailed) return;
  if (SITE.contactEmail) {
    try { await sendWithFormSubmit({ subject, replyTo, fields, trap }); } catch (error) { if (!kept) throw error; }
  } else if (!kept) throw new Error("The message could not be delivered");
}

/** Fallback when nothing is reachable: the same message, in the visitor's own mail app. */
export const mailtoLink = ({ subject, fields }) =>
  `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n"))}`;
