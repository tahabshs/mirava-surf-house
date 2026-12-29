import { useState } from "react";
import { Box, Btn, call, Empty, Field, Head, useAdmin, useLoad, useTr } from "./kit.jsx";

const ROLE = {
  OWNER: ["Owner", "Propriétaire", "Everything, including accounts and backups", "Tout, y compris les comptes et les sauvegardes"],
  ADMIN: ["Administrator", "Administrateur", "Everything except accounts, backups and opening the site", "Tout, sauf les comptes, les sauvegardes et l’ouverture du site"],
  STAFF: ["Team", "Équipe", "Reservations, calendar, arrivals and departures, housekeeping, guests, messages, writing down payments", "Réservations, calendrier, arrivées et départs, ménage, clients, messages, paiements reçus"],
};
const when = (iso, lang) => new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Shown once: the server keeps no readable copy. */
function NewPassword({ given, close }) {
  const tr = useTr();
  return (
    <div role="status" className="mb-6 rounded border-2 border-glass bg-white p-5">
      <h2 className="font-bold">{tr(`Temporary password for ${given.name}`, `Mot de passe provisoire de ${given.name}`)}</h2>
      <p className="my-3 select-all font-mono text-2xl">{given.password}</p>
      <p className="max-w-2xl text-ink/85">{tr("Give it in person or by phone. It is shown only now, works for 48 hours, and must be replaced at the first sign-in.", "Donnez-le de vive voix ou par téléphone. Il n’est affiché que maintenant, reste valable 48 heures et doit être remplacé à la première connexion.")}</p>
      <Btn className="mt-4" onClick={close}>{tr("I have passed it on", "Je l’ai transmis")}</Btn>
    </div>
  );
}

const TABLE = { rooms: ["room", "chambre"], activities: ["activity", "activité"], seasons: ["season", "saison"], promos: ["promo code", "code promo"], events: ["rooftop event", "soirée rooftop"], feeds: ["calendar link", "lien de calendrier"], blocks: ["closed dates", "dates fermées"] };
const DEED = { added: ["added", "ajout"], changed: ["changed", "modification"], deleted: ["deleted", "suppression"] };
const ACTION = {
  signed_in: ["Signed in", "Connexion"], sign_in_failed: ["Wrong password", "Mot de passe incorrect"], password_changed: ["Changed their password", "A changé son mot de passe"], password_reset: ["Gave a temporary password", "A donné un mot de passe provisoire"],
  person_added: ["Added a person", "A ajouté une personne"], person_changed: ["Changed an account", "A modifié un compte"], identity_seen: ["Opened identity details", "A ouvert des pièces d’identité"], settings_changed: ["Changed settings", "A modifié les réglages"],
  mode_changed: ["Switched the site mode", "A changé le mode du site"], photo_added: ["Added a photo", "A ajouté une photo"], exported: ["Downloaded an export", "A téléchargé un export"], backup_downloaded: ["Downloaded a backup", "A téléchargé une sauvegarde"], restored: ["Brought a backup back", "A restauré une sauvegarde"],
  guest_note: ["Changed the note about a guest", "A modifié la note d’un client"], guest_erased: ["Erased a guest’s details", "A effacé les données d’un client"],
};

function Activity() {
  const tr = useTr();
  const { lang, say } = useAdmin();
  const [list, , setList] = useLoad("/activity");
  const [end, setEnd] = useState(false);
  if (!list) return null;
  const more = () => call("/activity?before=" + list.at(-1).id).then((older) => { setList([...list, ...older]); if (older.length < 100) setEnd(true); }, say);
  const about = ({ action, data: d }) => (DEED[action] ? `${tr(...(TABLE[d.table] || [d.table, d.table]))}, ${tr(...DEED[action])}` : tr(...(ACTION[action] || [action, action])));
  const detail = ({ data: d }) => [d.title, d.name, d.renamed && `→ ${d.renamed}`, d.ref, d.role && tr(...(ROLE[d.role] || [d.role, d.role])), d.active === 0 && tr("closed", "fermé"), d.active === 1 && tr("reopened", "rouvert"), d.start && `${d.start} – ${d.end}`, d.fields?.join(", "), d.bookings?.join(", "), d.file, d.mode].filter(Boolean).join(" · ");
  return (
    <Box title={tr("Activity", "Activité")} className="mt-8">
      <p className="mb-4 text-sm text-ink/75">{tr("Everything done outside bookings. Each booking has its own history. Lines cannot be changed, and are kept for one year.", "Tout ce qui se fait hors des réservations. Chaque réservation a son propre historique. Les lignes ne peuvent pas être modifiées et sont gardées un an.")}</p>
      {list.length ? <ol className="space-y-1.5 text-sm">{list.map((x) => <li key={x.id} className="grid gap-x-4 border-t border-ink/10 pt-1.5 first:border-0 sm:grid-cols-[12rem_1fr]"><time dateTime={x.at} className="text-ink/75">{when(x.at, lang)}</time><span><strong>{x.author === "Server command" ? tr("Server command", "Commande du serveur") : x.author}</strong> · {about(x)}{detail(x) && <span className="text-ink/75"> · {detail(x)}</span>}</span></li>)}</ol> : <Empty>{tr("Nothing yet.", "Rien pour l’instant.")}</Empty>}
      {!end && list.length >= 100 && <Btn tone="plain" className="mt-4" onClick={more}>{tr("Older", "Plus ancien")}</Btn>}
    </Box>
  );
}

/** Accounts and what was done with them. Owners only. */
export default function Team() {
  const tr = useTr();
  const { lang, say, ask, me } = useAdmin();
  const [people, , setPeople] = useLoad("/people");
  const [open, setOpen] = useState(null);
  const [given, setGiven] = useState(null);
  const [bad, setBad] = useState("");
  const [version, setVersion] = useState(0);
  if (!people) return null;
  const done = (x) => { setPeople(x.people); setOpen(null); setBad(""); setVersion((v) => v + 1); say(tr("Saved", "Enregistré"), true); };
  const refused = (error) => { setBad(error.data?.field || ""); say(error); };
  const save = (e) => {
    e.preventDefault();
    if (open.id) call("/people/" + open.id, "PUT", open).then(done, refused);
    else call("/people", "POST", open).then((x) => { done(x); setGiven({ name: open.name, password: x.password }); }, refused);
  };
  const reset = async () => {
    if (!(await ask({ title: tr(`A new password for ${open.name}?`, `Un nouveau mot de passe pour ${open.name} ?`), text: tr("The current one stops working and every device is signed out.", "L’actuel ne marchera plus et tous les appareils seront déconnectés."), yes: tr("Create a temporary password", "Créer un mot de passe provisoire") }))) return;
    call(`/people/${open.id}/password`, "POST", {}).then((x) => { const { name } = open; done(x); setGiven({ name, password: x.password }); }, say);
  };
  const roles = Object.entries(ROLE).map(([k, [en, fr]]) => [k, tr(en, fr)]);
  return (
    <>
      <Head title={tr("Team", "Équipe")}><Btn onClick={() => { setGiven(null); setBad(""); setOpen({ name: "", login: "", role: "STAFF", active: 1 }); }}>{tr("Add a person", "Ajouter une personne")}</Btn></Head>
      {given && <NewPassword given={given} close={() => setGiven(null)} />}
      {open && (
        <form onSubmit={save} className="mb-6 rounded border-2 border-ink bg-white p-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field f={{ k: "name", label: tr("Full name", "Nom complet") }} bad={bad === "name"} value={open.name} onChange={(name) => setOpen((x) => ({ ...x, name }))} />
            {open.id ? <div><p className="mb-1 text-sm font-semibold">{tr("Sign-in name", "Identifiant")}</p><p className="py-2 font-mono">{open.login}</p></div> : <Field f={{ k: "login", label: tr("Sign-in name", "Identifiant"), hint: tr("Letters, digits, dots or dashes. It cannot be changed later.", "Lettres, chiffres, points ou tirets. Il ne pourra pas être modifié.") }} bad={bad === "login"} value={open.login} onChange={(login) => setOpen((x) => ({ ...x, login }))} />}
            <Field f={{ k: "role", label: tr("Role", "Rôle"), type: "select", options: roles, hint: tr(ROLE[open.role][2], ROLE[open.role][3]) }} bad={bad === "role"} value={open.role} onChange={(role) => setOpen((x) => ({ ...x, role }))} />
            {open.id && <Field f={{ k: "active", label: tr("May sign in", "Peut se connecter"), type: "bool" }} value={open.active} onChange={(active) => setOpen((x) => ({ ...x, active }))} />}
          </div>
          <div className="mt-5 flex flex-wrap gap-2"><Btn type="submit">{open.id ? tr("Save", "Enregistrer") : tr("Create the account", "Créer le compte")}</Btn><Btn tone="plain" onClick={() => setOpen(null)}>{tr("Close", "Fermer")}</Btn>{open.id && open.login !== me.login && <Btn tone="plain" className="ms-auto" onClick={reset}>{tr("New temporary password", "Nouveau mot de passe provisoire")}</Btn>}</div>
        </form>
      )}
      <ul className="divide-y divide-ink/15 rounded bg-white">{people.map((p) => (
        <li key={p.id}><button type="button" onClick={() => { setGiven(null); setBad(""); setOpen(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3.5 text-start hover:bg-sun/25">
          <strong className="min-w-48">{p.name}{p.login === me.login && <span className="font-normal text-ink/75"> ({tr("you", "vous")})</span>}</strong><span className="min-w-36">{tr(...ROLE[p.role])}</span>
          <span className={p.active ? "text-ink/75" : "font-semibold text-clay"}>{!p.active ? tr("closed", "fermé") : p.temporary_until ? tr("has not chosen a password yet", "n’a pas encore choisi son mot de passe") : p.last_sign_in ? `${tr("last signed in", "dernière connexion")} ${when(p.last_sign_in, lang)}` : ""}</span>
        </button></li>
      ))}</ul>
      <Activity key={version} />
    </>
  );
}
