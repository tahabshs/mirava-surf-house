import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Admin as Context, Btn, call, inputClass } from "./kit.jsx";
import { Bookings, Messages, Planning, Today } from "./Desk.jsx";
import { Activities, Events, Photos, Prices, Rooms, Settings, Sync, Texts } from "./House.jsx";

const TABS = [
  ["today", "Today", "Aujourd’hui", Today], ["bookings", "Bookings", "Réservations", Bookings], ["planning", "Calendar", "Calendrier", Planning], ["messages", "Messages", "Messages", Messages],
  ["rooms", "Rooms", "Chambres", Rooms], ["prices", "Seasons and codes", "Saisons et codes", Prices], ["activities", "Activities", "Activités", Activities], ["events", "Rooftop events", "Soirées rooftop", Events],
  ["texts", "Texts", "Textes", Texts], ["photos", "Photos", "Photos", Photos], ["sync", "Airbnb, Booking", "Airbnb, Booking", Sync], ["settings", "Settings", "Réglages", Settings],
];
const ERRORS = {
  network: ["No connection.", "Pas de connexion."], password: ["Wrong password.", "Mot de passe incorrect."], too_many: ["Too many tries. Wait 15 minutes.", "Trop d’essais. Attendez 15 minutes."],
  invalid: ["Check the highlighted field.", "Vérifiez le champ signalé."], in_use: ["This room has bookings or calendars. Untick “Open for booking” instead.", "Cette chambre a des réservations ou des calendriers. Décochez plutôt « Ouverte »."],
  season_overlap: ["These dates overlap another season.", "Ces dates chevauchent une autre saison."], unavailable: ["Not enough free places on these dates.", "Pas assez de places libres à ces dates."], dates: ["Check the dates.", "Vérifiez les dates."],
  over_total: ["This is more than what is owed. Write a reason to accept it.", "C’est plus que ce qui est dû. Écrivez une raison pour l’accepter."], over_paid: ["You cannot give back more than was received.", "Impossible de rendre plus que ce qui a été reçu."],
  not_confirmed: ["Confirm the request first.", "Confirmez d’abord la demande."], corrected: ["This line is already corrected.", "Cette ligne est déjà corrigée."], refund_first: ["Part of this money was given back. Correct the refund first.", "Une partie de cette somme a été rendue. Corrigez d’abord le remboursement."],
  paid_on: ["Check the date. It cannot be in the future.", "Vérifiez la date. Elle ne peut pas être dans le futur."], method: ["Choose a payment method from the list.", "Choisissez un mode de paiement dans la liste."], reason: ["Write a short reason.", "Écrivez une courte raison."],
  not_ready: ["Finish the list first.", "Terminez d’abord la liste."], amount: ["Check the amount.", "Vérifiez le montant."], image: ["This file could not be read as a photo.", "Ce fichier n’a pas pu être lu comme une photo."],
  name: ["Enter the guest’s name.", "Indiquez le nom du client."], room: ["Choose a room.", "Choisissez une chambre."], not_active: ["This booking has changed. Reload it.", "Cette réservation a changé. Rechargez-la."], server: ["The server had a problem.", "Le serveur a rencontré un problème."],
};

function Login({ onDone, tr, error }) {
  const [password, setPassword] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onDone(password); }} className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm rounded bg-white p-8">
        <h1 className="text-2xl font-bold">Mirava</h1>
        <label htmlFor="pw" className="mb-1 mt-6 block text-sm font-semibold">{tr("Back office password", "Mot de passe du back-office")}</label>
        <input id="pw" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
        <p role="alert" className="mt-2 min-h-6 text-sm font-semibold text-clay">{error}</p>
        <Btn type="submit" className="mt-2 w-full">{tr("Sign in", "Se connecter")}</Btn>
      </div>
    </form>
  );
}

export default function AdminApp() {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem("admin-lang") || "fr"; } catch { return "fr"; } });
  const [session, setSession] = useState("checking"); // checking | out | in
  const [tab, setTab] = useState(window.location.hash.slice(1).split("/")[0] || "today");
  const [focus, setFocus] = useState(null); // booking to open
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  const tr = useCallback((en, fr) => (lang === "fr" ? fr : en), [lang]);

  // The back office is written left to right in both its languages.
  useEffect(() => {
    document.documentElement.dir = "ltr";
    document.documentElement.lang = lang;
    document.body.classList.add("office");
    try { localStorage.setItem("admin-lang", lang); } catch { /* ignore */ }
    return () => document.body.classList.remove("office");
  }, [lang]);
  useEffect(() => { call("/settings").then(() => setSession("in"), () => setSession("out")); }, []);

  /** Shows a message. Errors arrive as objects, good news as text. */
  const say = useCallback((what, good = false) => {
    if (what?.code === "signed_out") { setSession("out"); return; }
    const text = typeof what === "string" ? what : tr(...(ERRORS[what?.code] || ["That did not work.", "Cela n’a pas fonctionné."]));
    setToast({ text, good });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 5000);
  }, [tr]);
  const open = useCallback((id, booking = null) => { setTab(id); setFocus(booking); history.replaceState(null, "", "#" + id); window.scrollTo(0, 0); }, []);
  const value = useMemo(() => ({ lang, say, open }), [lang, say, open]);

  const login = (password) => call("/login", "POST", { password }).then(() => { setToast(null); setSession("in"); }, say);
  const logout = () => call("/logout", "POST", {}).finally(() => setSession("out"));
  if (session === "checking") return <div className="min-h-screen bg-foam" />;
  if (session === "out") return <div className="bg-foam text-ink"><Login onDone={login} tr={tr} error={toast?.text} /></div>;

  const Tab = (TABS.find(([id]) => id === tab) || TABS[0])[3];
  return (
    <Context.Provider value={value}>
      <div className="min-h-screen bg-foam text-ink lg:grid lg:grid-cols-[220px_1fr]">
        <aside className="bg-ink text-foam lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-4 p-4 lg:block">
            <img src="/assets/word.webp" alt="Mirava" className="h-6 w-auto" />
            <div className="flex gap-4 text-sm lg:mt-3">
              <button type="button" onClick={() => setLang(lang === "fr" ? "en" : "fr")} className="underline">{lang === "fr" ? "English" : "Français"}</button>
              <a href="/" target="_blank" rel="noreferrer" className="underline">{tr("Site", "Site")}</a>
              <button type="button" onClick={logout} className="underline">{tr("Sign out", "Quitter")}</button>
            </div>
          </div>
          <nav aria-label="Back office"><ul className="flex overflow-x-auto px-2 pb-2 lg:block">{TABS.map(([id, en, fr]) => (
            <li key={id}><button type="button" onClick={() => open(id)} aria-current={tab === id ? "page" : undefined} className="w-full whitespace-nowrap rounded px-3 py-2 text-start text-[15px] hover:bg-foam/10 aria-[current]:bg-sun aria-[current]:font-bold aria-[current]:text-ink">{tr(en, fr)}</button></li>
          ))}</ul></nav>
        </aside>
        <main className="min-w-0 p-4 md:p-8"><Tab key={tab + (focus || "")} focus={focus} /></main>
      </div>
      <p role="status" className={toast ? `fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded px-5 py-3 font-semibold shadow-xl ${toast.good ? "bg-glass text-white" : "bg-clay text-white"}` : "sr-only"}>{toast?.text}</p>
    </Context.Provider>
  );
}
