import { SITE } from "../config/site.js";

const ENDPOINT = "https://formsubmit.co/ajax/";
export const canEmail = Boolean(SITE.contactEmail);

/**
 * Delivers a form to the house inbox through FormSubmit (free, no account).
 * `fields` is a plain object; its keys become the rows of the e-mail.
 * Resolves only when the service confirms it accepted the message.
 */
export async function sendEmail({ subject, replyTo, fields, trap = "" }) {
  if (!canEmail) throw new Error("No contact e-mail is configured");
  const r = await fetch(ENDPOINT + encodeURIComponent(SITE.contactEmail), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...fields, _subject: subject, _replyto: replyTo, _template: "table", _honey: trap }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || String(body.success) !== "true") throw new Error(body.message || `E-mail service answered ${r.status}`);
}

/** Fallback when the service is unreachable: the same message, in the visitor's own mail app. */
export const mailtoLink = ({ subject, fields }) =>
  `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n"))}`;
