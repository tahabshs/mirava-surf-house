import { useState } from "react";
import { Btn, inputClass } from "./kit.jsx";
import { Logo } from "../components/Logo.jsx";
import { explain } from "./errors.jsx";

/** Screens shown before the back office opens. They stand alone: no session exists yet. */
function Card({ title, intro, children, onSubmit }) {
  return (
    <form onSubmit={onSubmit} className="grid min-h-screen place-items-center bg-foam p-6 text-ink">
      <div className="w-full max-w-sm rounded bg-white p-8">
        <Logo kind="mark" className="h-10 w-auto text-2xl" />
        <h1 className="mt-5 text-2xl font-bold">{title}</h1>
        {intro && <p className="mt-2 text-ink/85">{intro}</p>}
        {children}
      </div>
    </form>
  );
}
const Input = ({ id, label, hint, ...p }) => <div className="mt-4"><label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label><input id={id} required {...p} className={inputClass} />{hint && <p className="mt-1 text-xs text-ink/75">{hint}</p>}</div>;
const Problem = ({ error, tr }) => <p role="alert" className="mt-3 min-h-6 text-sm font-semibold text-clay">{error ? explain(error, tr) : ""}</p>;

export function Login({ onLogin, noAccount, tr }) {
  const [x, setX] = useState({ login: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setX((v) => ({ ...v, [k]: e.target.value }));
  const submit = (e) => { e.preventDefault(); setBusy(true); setError(null); onLogin(x).catch((problem) => { setError(problem); setBusy(false); }); };
  if (noAccount) return (
    <Card title={tr("No account yet", "Aucun compte pour l’instant")} intro={tr("Create the owner’s account with this command, on the computer that runs the site:", "Créez le compte du propriétaire avec cette commande, sur l’ordinateur qui fait tourner le site :")} onSubmit={(e) => { e.preventDefault(); window.location.reload(); }}>
      <code className="mt-4 block overflow-x-auto rounded bg-ink px-4 py-3 text-sm text-foam">npm run owner amina "Amina Alaoui"</code>
      <Btn type="submit" className="mt-5 w-full">{tr("Done, sign in", "C’est fait, se connecter")}</Btn>
    </Card>
  );
  return (
    <Card title={tr("Back office", "Back-office")} onSubmit={submit}>
      <Input id="login" label={tr("Sign-in name", "Identifiant")} autoComplete="username" autoCapitalize="none" spellCheck="false" autoFocus value={x.login} onChange={set("login")} />
      <Input id="pw" label={tr("Password", "Mot de passe")} type="password" autoComplete="current-password" value={x.password} onChange={set("password")} />
      <Problem error={error} tr={tr} />
      <Btn type="submit" className="mt-2 w-full" disabled={busy}>{busy ? tr("Checking…", "Vérification…") : tr("Sign in", "Se connecter")}</Btn>
      <p className="mt-4 text-sm text-ink/75">{tr("Password forgotten? Ask the owner for a temporary one.", "Mot de passe oublié ? Demandez-en un provisoire au propriétaire.")}</p>
    </Card>
  );
}

/** `forced`: the person signed in with a temporary password and must replace it first. */
export function ChoosePassword({ onSave, onCancel, forced, tr }) {
  const [x, setX] = useState({ current: "", next: "", again: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setX((v) => ({ ...v, [k]: e.target.value }));
  const differs = x.again.length > 0 && x.again !== x.next;
  const submit = (e) => { e.preventDefault(); if (x.again !== x.next) return; setBusy(true); setError(null); onSave({ current: x.current, next: x.next }).catch((problem) => { setError(problem); setBusy(false); }); };
  return (
    <Card title={tr("Choose your password", "Choisissez votre mot de passe")} intro={forced ? tr("The temporary one only opens this page.", "Le mot de passe provisoire n’ouvre que cette page.") : tr("Your other devices will be signed out.", "Vos autres appareils seront déconnectés.")} onSubmit={submit}>
      <Input id="current" label={forced ? tr("Temporary password", "Mot de passe provisoire") : tr("Current password", "Mot de passe actuel")} type="password" autoComplete="current-password" autoFocus value={x.current} onChange={set("current")} />
      <Input id="next" label={tr("New password", "Nouveau mot de passe")} hint={tr("At least 12 characters. A few unrelated words work well.", "Au moins 12 caractères. Quelques mots sans rapport conviennent bien.")} type="password" autoComplete="new-password" minLength="12" value={x.next} onChange={set("next")} />
      <Input id="again" label={tr("Once more", "Encore une fois")} hint={differs ? tr("The two are different.", "Les deux sont différents.") : ""} type="password" autoComplete="new-password" value={x.again} onChange={set("again")} />
      <Problem error={error} tr={tr} />
      <div className="mt-2 flex gap-2"><Btn type="submit" className="flex-1" disabled={busy || !x.next || x.again !== x.next}>{tr("Save", "Enregistrer")}</Btn><Btn tone="plain" onClick={onCancel}>{forced ? tr("Sign out", "Quitter") : tr("Go back", "Retour")}</Btn></div>
    </Card>
  );
}
