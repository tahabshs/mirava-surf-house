import { useState } from "react";
import { Btn, call, dateTime, Empty, Head, useAdmin, useCan, useLoad, useTr } from "./kit.jsx";

/** Holds guests' private links, so it is not for everybody. */
function SentMail() {
  const tr = useTr();
  const { lang, say } = useAdmin();
  const [mail, reload] = useLoad("/outbox");
  const [show, setShow] = useState(null);
  if (!mail) return null;
  const again = (m) => call(`/outbox/${m.id}/again`, "POST", {}).then(() => { reload(); say(tr("It will be sent again", "Nouvel essai en cours"), true); }, say);
  const state = (m) => {
    if (m.sent) return tr(`accepted by the mail server, ${dateTime(m.sent, lang)}`, `accepté par le serveur d’e-mail, ${dateTime(m.sent, lang)}`);
    if (m.gave_up) return tr("never sent", "jamais envoyé");
    return m.tries || m.error ? tr("waiting for the next try", "en attente du prochain essai") : tr("waiting", "en attente");
  };
  return (
    <>
      <h2 className="mb-3 mt-10 text-lg font-bold">{tr("E-mails written by the site", "E-mails écrits par le site")}</h2>
      <p className="mb-4 max-w-3xl text-ink/85">{tr("“Accepted” means that the message left. The site cannot know whether the guest received or read it. Copies are kept for three months.", "« Accepté » veut dire que le message est parti. Le site ne peut pas savoir si le client l’a reçu ou lu. Les copies sont gardées trois mois.")}</p>
      {mail.length ? <ul className="divide-y divide-ink/10 rounded bg-white">{mail.map((m) => <li key={m.id}><button type="button" onClick={() => setShow(show === m.id ? null : m.id)} className="flex w-full flex-wrap justify-between gap-x-6 px-5 py-3 text-start hover:bg-sun/25"><span>{m.subject}<span className="block text-sm text-ink/75">{m.recipient}</span></span><span className={`text-sm font-semibold ${m.sent ? "" : "text-clay"}`}>{state(m)}</span></button>{show === m.id && !m.sent && (m.error || m.gave_up) && <div className="flex flex-wrap items-center gap-4 px-5 pb-3 text-sm">{m.error && <span className="break-all">{tr("Answer of the mail server:", "Réponse du serveur d’e-mail :")} {m.error}</span>}{m.gave_up && <Btn tone="plain" onClick={() => again(m)}>{tr("Try again", "Réessayer")}</Btn>}</div>}{show === m.id && <iframe title={m.subject} sandbox="" srcDoc={m.html} className="h-[600px] w-full border-t border-ink/10" />}</li>)}</ul> : <Empty>{tr("None yet.", "Aucun.")}</Empty>}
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
