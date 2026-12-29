import { useState } from "react";
import { call, Empty, Head, useCan, useLoad, useTr } from "./kit.jsx";

/** Holds guests' private links, so it is not for everybody. */
function SentMail() {
  const tr = useTr();
  const [mail] = useLoad("/outbox");
  const [show, setShow] = useState(null);
  if (!mail) return null;
  return (
    <>
      <h2 className="mb-3 mt-10 text-lg font-bold">{tr("E-mails written by the site", "E-mails écrits par le site")}</h2>
      {mail.length ? <ul className="divide-y divide-ink/10 rounded bg-white">{mail.map((m) => <li key={m.id}><button type="button" onClick={() => setShow(show === m.id ? null : m.id)} className="flex w-full flex-wrap justify-between gap-x-6 px-5 py-3 text-start hover:bg-sun/25"><span>{m.subject}<span className="block text-sm text-ink/75">{m.recipient}</span></span><span className={`text-sm font-semibold ${m.sent ? "" : "text-clay"}`}>{m.sent ? `${tr("sent", "envoyé")} ${m.sent.slice(0, 16).replace("T", " ")}` : m.error || tr("waiting", "en attente")}</span></button>{show === m.id && <iframe title={m.subject} sandbox="" srcDoc={m.html} className="h-[600px] w-full border-t border-ink/10" />}</li>)}</ul> : <Empty>{tr("None yet.", "Aucun.")}</Empty>}
    </>
  );
}

export default function Messages() {
  const tr = useTr();
  const [list, reload] = useLoad("/messages");
  const can = useCan();
  if (!list) return null;
  return (
    <>
      <Head title="Messages" />
      {list.length ? <ul className="space-y-2">{list.map((m) => (
        <li key={m.id}><details className="rounded bg-white" onToggle={(e) => e.currentTarget.open && !m.read && call(`/messages/${m.id}/read`, "POST", {}).then(reload)}>
          <summary className={`cursor-pointer px-5 py-3.5 ${m.read ? "" : "font-bold"}`}>{m.subject} <span className="text-sm font-normal text-ink/75">{m.email}, {m.created.slice(0, 10)}</span></summary>
          <dl className="space-y-2 px-5 pb-5">{Object.entries(m.fields).map(([k, v]) => <div key={k}><dt className="text-sm text-ink/75">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}<a className="inline-block font-semibold underline" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: " + m.subject)}`}>{tr("Reply", "Répondre")}</a></dl>
        </details></li>
      ))}</ul> : <Empty>{tr("No message yet.", "Aucun message.")}</Empty>}
      {can("settings") && <SentMail />}
    </>
  );
}
