import { SITE } from "../config/site.js";
import { api, site } from "./site.js";

export const canEmail = site.online;

/** Hands a form to our server, which keeps it in the back office and e-mails it to the house. No other service sees it. */
export const sendEmail = ({ subject, replyTo, fields, trap = "" }) => api("/message", { body: { subject, email: replyTo, fields, trap } });

/** Fallback when nothing is reachable: the same message, in the visitor's own mail app. */
export const mailtoLink = ({ subject, fields }) =>
  `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n"))}`;
