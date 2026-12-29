import { useState } from "react";
import { useT } from "../i18n/index.jsx";
import { canEmail, mailtoLink, sendEmail } from "../lib/email.js";
import { Button } from "./ui.jsx";

const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** Validation, sending and status for any form that is delivered by e-mail. */
export function useEmailForm({ fields, initial, subject, rows }) {
  const { t, lang } = useT();
  const f = t.contact.f;
  const empty = Object.fromEntries(fields.map((x) => [x.name, ""]));
  const [values, setValues] = useState({ ...empty, ...initial });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | ok | err | cfg

  const problem = (x, value) => {
    if (!value.trim()) return x.optional ? undefined : f.req;
    if (x.type === "email" && !looksLikeEmail(value)) return f.bad;
    if (x.min && Number(value) < x.min) return f.req;
    return undefined;
  };
  const change = (x) => (e) => {
    const { value } = e.target;
    setValues((p) => ({ ...p, [x.name]: value }));
    if (errors[x.name]) setErrors((p) => ({ ...p, [x.name]: problem(x, value) }));
  };
  const message = () => {
    const written = fields.filter((x) => values[x.name].trim());
    return {
      subject: subject(values),
      replyTo: values.email.trim(),
      fields: { ...rows?.(), ...Object.fromEntries(written.map((x) => [x.label, values[x.name].trim()])), Language: lang.toUpperCase() },
    };
  };
  const submit = async (e) => {
    e.preventDefault();
    if (status === "sending") return;
    const form = e.currentTarget;
    const found = Object.fromEntries(fields.map((x) => [x.name, problem(x, values[x.name])]).filter(([, m]) => m));
    setErrors(found);
    const first = fields.find((x) => found[x.name]);
    if (first) {
      form.elements[first.name].focus();
      return;
    }
    if (!canEmail) {
      setStatus("cfg");
      return;
    }
    setStatus("sending");
    try {
      await sendEmail({ ...message(), trap: form.elements.website.value });
      setStatus("ok");
      setValues((v) => ({ ...v, ...empty }));
    } catch (error) {
      console.warn("The form was not delivered.", error);
      setStatus("err");
    }
  };
  return { fields, values, errors, status, change, submit, message };
}

function Field({ x, form }) {
  const Tag = x.options ? "select" : x.rows ? "textarea" : "input";
  const { name, label, options, optional, half, ...rest } = x;
  const error = form.errors[name];
  return (
    <div className={half ? "" : "sm:col-span-2"}>
      <label htmlFor={"f-" + name} className="text-sm opacity-85">{label}</label>
      <Tag id={"f-" + name} name={name} value={form.values[name]} onChange={form.change(x)} required={!optional}
        aria-invalid={Boolean(error)} aria-describedby={error ? "e-" + name : undefined} dir={/email|tel/.test(x.type) ? "ltr" : undefined} className="field resize-none rtl:text-right" {...rest}>
        {options && [<option key="" value="" />, ...options.map((o) => <option key={o}>{o}</option>)]}
      </Tag>
      {error && <p id={"e-" + name} className="mt-1.5 text-sm font-semibold text-[var(--error,#ffb071)]">{error}</p>}
    </div>
  );
}

/** Fields, hidden spam trap, submit button and status line. */
export function EmailForm({ form, send, note, tone, children }) {
  const { t } = useT();
  const f = t.contact.f;
  const { status } = form;
  return (
    <form onSubmit={form.submit} noValidate className="grid gap-6 sm:grid-cols-2">
      {form.fields.map((x) => <Field key={x.name} x={x} form={form} />)}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute h-0 w-0 opacity-0" />
      {children}
      {note && <p className="text-sm opacity-85 sm:col-span-2">{note}</p>}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
        <Button as="button" type="submit" tone={tone} disabled={status === "sending"} className="disabled:opacity-60">{status === "sending" ? f.sending : send || f.send}</Button>
        <p role="status" className="max-w-xs text-[15px]">
          {{ ok: f.ok, err: f.err, cfg: f.cfg }[status]}
          {status === "err" && <> <a href={mailtoLink(form.message())} className="link font-semibold">{f.mailApp}</a></>}
        </p>
      </div>
    </form>
  );
}
