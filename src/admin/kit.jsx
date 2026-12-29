import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Ban, BedDouble, Check, CircleHelp, Clock, LogOut, UserX, X } from "lucide-react";
import { formatMoney } from "../../shared/property.js";
import { api, site } from "../lib/site.js";

/* Back-office words live beside their use: tr("English", "Français"). */
export const Admin = createContext(null);
export const useAdmin = () => useContext(Admin);
/** Hides what this person may not do. The server checks again: this only avoids useless buttons. */
export const useCan = () => { const { can } = useAdmin(); return (permission) => can.includes(permission); };
export const useTr = () => { const { lang } = useAdmin(); return useCallback((en, fr) => (lang === "fr" ? fr : en), [lang]); };

export const call = (path, method, body) => api("/admin" + path, { method, body });
export const currency = () => site.property.currency;
export const money = (n) => formatMoney(n || 0, "fr", currency());
export const shortDate = (d, lang) => new Date(d.slice(0, 10) + "T00:00:00Z").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const dateTime = (iso, lang) => new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const nameOf = (v, lang) => v?.[lang] || v?.fr || v?.en || "";

/** Loads one address and keeps it: [data, reload, setData]. A slow answer never replaces a newer one. */
export function useLoad(path) {
  const { say } = useAdmin();
  const [data, setData] = useState(null);
  const latest = useRef(0);
  const reload = useCallback(() => {
    const mine = ++latest.current;
    return call(path).then((x) => { if (mine === latest.current) setData(x); }, say);
  }, [path, say]);
  useEffect(() => { reload(); }, [reload]);
  return [data, reload, setData];
}

/** The value once the person has stopped typing. */
export function useSettled(value, wait = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), wait); return () => clearTimeout(timer); }, [value, wait]);
  return settled;
}

const TONE = { main: "bg-ink text-white hover:bg-glass", plain: "border border-ink/30 bg-white hover:border-ink", danger: "border border-clay text-clay hover:bg-clay hover:text-white" };
export const Btn = ({ tone = "main", className = "", ...p }) => <button type="button" className={`rounded px-3.5 py-2 text-sm font-semibold transition-colors disabled:opacity-45 ${TONE[tone]} ${className}`} {...p} />;
export const Head = ({ title, children }) => <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{title}</h1><div className="flex flex-wrap gap-2">{children}</div></div>;
export const Box = ({ title, children, className = "" }) => <section className={`rounded bg-white p-5 ${className}`}>{title && <h2 className="mb-3 font-bold">{title}</h2>}{children}</section>;
export const DownloadLink = ({ href, children }) => <a href={"/api/admin/export/" + href} className="rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink">{children}</a>;
export const Empty = ({ children }) => <p className="py-6 text-ink/75">{children}</p>;

/** Each status has a sign as well as a colour, so it can be told apart without seeing colours. */
const STATUS = {
  REQUESTED: ["To confirm", "À confirmer", "bg-sun", CircleHelp], CONFIRMED: ["Confirmed", "Confirmée", "bg-glass text-white", Check], CHECKED_IN: ["In the house", "Sur place", "bg-petrol text-white", BedDouble], CHECKED_OUT: ["Left", "Partie", "bg-[#BFDCD6]", LogOut],
  CANCELLED: ["Cancelled", "Annulée", "bg-ink/15", X], REJECTED: ["Refused", "Refusée", "bg-ink/15", Ban], NO_SHOW: ["Did not come", "Non présentée", "bg-clay text-white", UserX], EXPIRED: ["Expired", "Expirée", "bg-ink/15", Clock],
};
const PAYMENT = {
  UNPAID: ["Nothing received", "Rien reçu", "bg-ember"], DEPOSIT_RECEIVED: ["Deposit received", "Acompte reçu", "bg-sun"], PARTIALLY_PAID: ["Partly paid", "Payé en partie", "bg-sun"],
  FULLY_PAID: ["Fully paid", "Tout payé", "bg-glass text-white"], REFUNDED: ["Refunded", "Remboursé", "bg-ink/15"],
};
export const STATUSES = Object.keys(STATUS);
export const PAYMENTS = Object.keys(PAYMENT);
function Badge({ words: [en, fr, tone, Sign] }) {
  const tr = useTr();
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold ${tone}`}>{Sign && <Sign size={12} strokeWidth={3} aria-hidden="true" />}{tr(en, fr)}</span>;
}
export const Status = ({ value }) => <Badge words={STATUS[value]} />;
export const PaymentStatus = ({ value }) => <Badge words={PAYMENT[value]} />;
export const useStatusName = () => { const tr = useTr(); return (s) => tr(STATUS[s][0], STATUS[s][1]); };
export const usePaymentName = () => { const tr = useTr(); return (s) => tr(PAYMENT[s][0], PAYMENT[s][1]); };
export const statusTone = (s) => STATUS[s][2];
export const StatusSign = ({ value }) => { const Sign = STATUS[value][3]; return <Sign size={13} strokeWidth={3} aria-hidden="true" className="shrink-0" />; };
/** "Bed 3" for a place that only has a number, or the name the house gave it. */
export const usePlaceName = () => { const tr = useTr(); return (label, kind) => (/^\d+$/.test(label) ? `${kind === "shared" ? tr("Bed", "Lit") : tr("Room", "Chambre")} ${label}` : label); };

export function Pager({ page, pages, total, onPage }) {
  const tr = useTr();
  if (pages < 2) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      <Btn tone="plain" disabled={page <= 1} onClick={() => onPage(page - 1)}>{tr("Previous", "Précédent")}</Btn>
      <span className="text-sm">{tr(`Page ${page} of ${pages}`, `Page ${page} sur ${pages}`)} ({total})</span>
      <Btn tone="plain" disabled={page >= pages} onClick={() => onPage(page + 1)}>{tr("Next", "Suivant")}</Btn>
    </nav>
  );
}

/** A question in the page: { title, text, fields, start, yes, danger, answer }. Used before anything that cannot be taken back. */
export function AskDialog({ title, text, fields = [], start = {}, yes, danger, answer }) {
  const tr = useTr();
  const [values, setValues] = useState(start);
  const box = useRef(null);
  useEffect(() => { const d = box.current; d.showModal(); return () => d.close(); }, []);
  const missing = fields.some((f) => f.required && !String(values[f.k] ?? "").trim());
  return (
    <dialog ref={box} aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); answer(null); }} className="w-full max-w-lg rounded bg-white p-6 text-ink shadow-2xl backdrop:bg-ink/60">
      <form onSubmit={(e) => { e.preventDefault(); if (!missing) answer(values); }}>
        <h2 id="ask-title" className="text-xl font-bold">{title}</h2>
        {text && <div className="mt-3 max-h-60 overflow-y-auto whitespace-pre-line">{text}</div>}
        {fields.length > 0 && <div className="mt-5 grid gap-4">{fields.map((f) => <Field key={f.k} f={{ ...f, id: "ask-" + f.k }} value={values[f.k]} onChange={(v) => setValues((x) => ({ ...x, [f.k]: v }))} />)}</div>}
        <div className="mt-6 flex flex-wrap gap-2"><Btn type="submit" tone={danger ? "danger" : "main"} disabled={missing}>{yes}</Btn><Btn tone="plain" onClick={() => answer(null)}>{tr("Go back", "Retour")}</Btn></div>
      </form>
    </dialog>
  );
}

/** Saves something that may affect guests. If the server names bookings, shows them and saves again only after a yes. */
export function useCarefulSave() {
  const tr = useTr();
  const { ask, lang } = useAdmin();
  return useCallback((path, method, body) => call(path, method, body).catch(async (error) => {
    if (error.code !== "has_bookings") throw error;
    const list = error.data.bookings.map((b) => `${b.ref} · ${b.name} · ${shortDate(b.arrival, lang)} – ${shortDate(b.departure, lang)}`).join("\n");
    const more = error.data.count > error.data.bookings.length ? "\n…" : "";
    const go = await ask({ title: tr(`${error.data.count} booking(s) are on these dates`, `${error.data.count} réservation(s) sur ces dates`), text: `${tr("They stay valid. Contact these guests or move them:", "Elles restent valables. Contactez ces clients ou déplacez-les :")}\n\n${list}${more}`, yes: tr("Save anyway", "Enregistrer quand même"), danger: true });
    return go ? call(path, method, { ...body, force: true }) : null;
  }), [tr, ask, lang]);
}

function Pick({ f, value, onChange }) {
  const full = value.length >= (f.max ?? Infinity);
  return (
    <fieldset className="sm:col-span-full">
      <legend className="mb-2 text-sm font-semibold">{f.label}</legend>
      <div className="flex flex-wrap gap-2">{f.options.map(([v, label, remark]) => {
        const on = value.includes(v);
        return (
          <label key={v} className={`flex items-center gap-2 rounded border px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-sun ${on ? "border-ink bg-ink text-white" : full ? "border-ink/15 text-ink/60" : "cursor-pointer border-ink/30 bg-white hover:border-ink"}`}>
            <input type="checkbox" checked={on} disabled={!on && full} onChange={() => onChange(on ? value.filter((x) => x !== v) : [...value, v])} className="h-4 w-4 accent-sun" />
            <span>{label}{remark && <span className="block text-xs font-normal">{remark}</span>}</span>
          </label>
        );
      })}</div>
      {f.hint && <p className="mt-2 text-xs text-ink/75">{f.hint}</p>}
    </fieldset>
  );
}

export const inputClass = "w-full rounded border border-ink/30 bg-white px-3 py-2 text-[15px] focus:border-ink focus:outline-none focus:ring-2 focus:ring-sun";
/**
 * One field, drawn from a description:
 * { k, label, type: text | area | number | date | bool | select | pick | i18n | i18nArea, options, hint, max }
 * "pick" chooses several options, up to `max`: [value, label, remark].
 */
export function Field({ f, value, onChange, bad }) {
  const id = f.id || "a-" + f.k;
  if (f.type === "bool") return <label className="flex items-center gap-2.5 self-end py-2"><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-ink" /><span>{f.label}{f.hint && <span className="block text-xs text-ink/75">{f.hint}</span>}</span></label>;
  if (f.type === "pick") return <Pick f={f} value={value || []} onChange={onChange} />;
  const cls = `${inputClass} ${bad ? "!border-clay ring-2 ring-clay/40" : ""}`;
  const control = f.type === "select" ? (
    <select id={id} value={value ?? ""} onChange={(e) => onChange(typeof f.options[0]?.[0] === "number" ? Number(e.target.value) : e.target.value)} className={cls}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
  ) : f.type?.startsWith("i18n") ? (
    <div className="grid gap-2 md:grid-cols-3">
      {["fr", "en", "ar"].map((l) => {
        const Tag = f.type === "i18nArea" ? "textarea" : "input";
        return <div key={l}><span aria-hidden="true" className="block text-[11px] font-bold text-ink/70">{l.toUpperCase()}</span><Tag aria-label={`${f.label} ${l}`} dir={l === "ar" ? "rtl" : "ltr"} rows={Tag === "textarea" ? 3 : undefined} value={value?.[l] || ""} onChange={(e) => onChange({ ...value, [l]: e.target.value })} className={cls} /></div>;
      })}
    </div>
  ) : f.type === "area" ? <textarea id={id} rows="3" value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={cls} />
    : <input id={id} type={f.type || "text"} step={f.step} value={value ?? ""} onChange={(e) => onChange(f.type === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)} className={cls} />;
  return (
    <div className={f.wide || f.type?.startsWith("i18n") || f.type === "area" ? "sm:col-span-full" : ""}>
      <label htmlFor={f.type?.startsWith("i18n") ? undefined : id} className="mb-1 block text-sm font-semibold">{f.label}</label>
      {control}
      {f.hint && <p className="mt-1 text-xs text-ink/75">{f.hint}</p>}
    </div>
  );
}

/** List, add, change and delete the rows of one table. `line` draws a row; `extra` adds controls to the form. */
export function Table({ name, fields, blank, line, title, intro, onChange, extra }) {
  const tr = useTr();
  const { say, ask } = useAdmin();
  const careful = useCarefulSave();
  const [rows, , setRows] = useLoad("/" + name);
  const [open, setOpen] = useState(null);
  const [bad, setBad] = useState("");
  if (!rows) return null;
  const done = (next) => { setRows(next); setOpen(null); setBad(""); say(tr("Saved", "Enregistré"), true); onChange?.(); };
  const save = (e) => { e.preventDefault(); careful(`/${name}${open.id ? "/" + open.id : ""}`, open.id ? "PUT" : "POST", open).then((next) => next && done(next), (error) => { setBad(error.data?.field || ""); say(error); }); };
  const remove = async () => { if (await ask({ title: tr("Delete for good?", "Supprimer définitivement ?"), yes: tr("Delete", "Supprimer"), danger: true })) call(`/${name}/${open.id}`, "DELETE").then(done, say); };
  return (
    <div>
      <Head title={title}><Btn onClick={() => { setBad(""); setOpen({ ...blank }); }}>{tr("Add", "Ajouter")}</Btn></Head>
      {intro && <p className="-mt-3 mb-5 max-w-3xl text-ink/85">{intro}</p>}
      {open && (
        <form onSubmit={save} className="mb-6 rounded border-2 border-ink bg-white p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{fields.filter((f) => !f.when || f.when(open)).map((f) => <Field key={f.k} f={f} value={open[f.k]} bad={bad === f.k} onChange={(v) => setOpen((o) => ({ ...o, [f.k]: v }))} />)}</div>
          {extra?.(open, setOpen)}
          <div className="mt-5 flex flex-wrap gap-2"><Btn type="submit">{tr("Save", "Enregistrer")}</Btn><Btn tone="plain" onClick={() => setOpen(null)}>{tr("Close", "Fermer")}</Btn>{open.id && <Btn tone="danger" className="ms-auto" onClick={remove}>{tr("Delete", "Supprimer")}</Btn>}</div>
        </form>
      )}
      {rows.length ? <ul className="divide-y divide-ink/15 rounded bg-white">{rows.map((r) => <li key={r.id}><button type="button" onClick={() => { setBad(""); setOpen(r); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3.5 text-start hover:bg-sun/25">{line(r)}</button></li>)}</ul> : <Empty>{tr("Nothing here yet.", "Rien pour l’instant.")}</Empty>}
    </div>
  );
}

/** Shrinks a picture in the browser before sending it: phones take photos far larger than a page needs. */
export async function uploadPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((r) => canvas.toBlob(r, "image/webp", 0.84));
  const r = await fetch("/api/admin/photos", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
  if (!r.ok) throw Object.assign(new Error("image"), { code: "image" });
  return (await r.json()).url;
}
export function PhotoButton({ onDone, children }) {
  const { say } = useAdmin();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    setBusy(true);
    try { for (const f of files) await onDone(await uploadPhoto(f)); } catch { say({ code: "image" }); } finally { setBusy(false); }
  };
  return <label className={`inline-block cursor-pointer rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold hover:border-ink ${busy ? "opacity-50" : ""}`}>{busy ? "…" : children}<input type="file" accept="image/*" multiple disabled={busy} onChange={pick} className="sr-only" /></label>;
}
