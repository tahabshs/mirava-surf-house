import { useState } from "react";
import { useT } from "../i18n/index.jsx";
import { SITE, hasEmailJs, hasWhatsApp, waLink } from "../config/site.js";
import { Button } from "./ui.jsx";

const EMPTY = { name: "", email: "", subject: "", message: "" };
const FIELDS = { name: { autoComplete: "name" }, email: { type: "email", autoComplete: "email" }, subject: {}, message: { rows: 3 } };

/** Delivers through whichever channel is configured. Returns the status to display. */
async function deliver(v) {
  if (hasEmailJs) {
    const { serviceId, templateId, publicKey } = SITE.emailjs;
    const { default: emailjs } = await import("@emailjs/browser");
    await emailjs.send(serviceId, templateId, { from_name: v.name, reply_to: v.email, subject: v.subject, message: v.message }, { publicKey });
    return "ok";
  }
  const text = `${v.subject}\n\n${v.message}\n\n${v.name}\n${v.email}`;
  if (hasWhatsApp) {
    window.open(waLink(text), "_blank", "noopener");
    return "waOpen";
  }
  if (SITE.contactEmail) {
    window.location.href = `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(v.subject)}&body=${encodeURIComponent(text)}`;
    return "mail";
  }
  return "cfg";
}

export default function ContactForm() {
  const { t } = useT();
  const f = t.contact.f;
  const [v, setV] = useState(EMPTY);
  const [err, setErr] = useState({});
  const [status, setStatus] = useState("idle");
  const notes = { ok: f.ok, err: f.err, cfg: f.cfg, mail: t.contact.mail, waOpen: t.contact.waOpen };

  const problem = (k, value) => {
    if (!value.trim()) return f.req;
    if (k === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return f.bad;
    return undefined;
  };
  const change = (k) => (e) => {
    const { value } = e.target;
    setV((p) => ({ ...p, [k]: value }));
    if (err[k]) setErr((p) => ({ ...p, [k]: problem(k, value) }));
  };
  const submit = async (e) => {
    e.preventDefault();
    if (status === "sending") return;
    const found = Object.fromEntries(Object.keys(v).map((k) => [k, problem(k, v[k])]).filter(([, m]) => m));
    setErr(found);
    const first = Object.keys(found)[0];
    if (first) {
      e.currentTarget.elements[first].focus();
      return;
    }
    setStatus("sending");
    try {
      const result = await deliver(v);
      setStatus(result);
      if (result === "ok") setV(EMPTY);
    } catch {
      setStatus("err");
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 sm:grid-cols-2">
      {Object.entries(FIELDS).map(([k, props]) => {
        const Tag = k === "message" ? "textarea" : "input";
        const full = k === "subject" || k === "message";
        return (
          <div key={k} className={full ? "sm:col-span-2" : ""}>
            <label htmlFor={"f-" + k} className="text-sm text-foam/85">{f[k]}</label>
            <Tag id={"f-" + k} name={k} value={v[k]} onChange={change(k)} required aria-invalid={Boolean(err[k])} aria-describedby={err[k] ? "e-" + k : undefined} className="field resize-none" {...props} />
            {err[k] && <p id={"e-" + k} className="mt-1.5 text-sm font-medium text-sun">{err[k]}</p>}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
        <Button as="button" type="submit" disabled={status === "sending"} className="disabled:opacity-60">{status === "sending" ? f.sending : f.send}</Button>
        <p role="status" className="max-w-xs text-[15px]">{notes[status]}</p>
      </div>
    </form>
  );
}
