import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Admin as Context, AskDialog, call } from "./kit.jsx";
import { Logo } from "../components/Logo.jsx";
import { explain } from "./errors.jsx";
import Board from "./Board.jsx";
import Bookings from "./Bookings.jsx";
import Calendar from "./Calendar.jsx";
import Guests from "./Guests.jsx";
import { Activities, Events, Photos, Prices, Rooms, Settings, Sync, Texts } from "./House.jsx";
import Messages from "./Messages.jsx";
import Reports from "./Reports.jsx";
import { ChoosePassword, Login } from "./SignIn.jsx";
import Team from "./Team.jsx";
import Today from "./Today.jsx";

/** The last word is the permission a person needs to see the tab (server/roles.js). */
const TABS = [
  ["today", "Today", "Aujourd’hui", Today, "desk"], ["bookings", "Bookings", "Réservations", Bookings, "desk"], ["planning", "Calendar", "Calendrier", Calendar, "desk"], ["board", "Housekeeping", "Ménage", Board, "desk"],
  ["guests", "Guests", "Clients", Guests, "desk"], ["messages", "Messages", "Messages", Messages, "desk"], ["reports", "Reports", "Rapports", Reports, "reports"],
  ["rooms", "Rooms", "Chambres", Rooms, "house"], ["prices", "Seasons and codes", "Saisons et codes", Prices, "house"], ["activities", "Activities", "Activités", Activities, "house"], ["events", "Rooftop events", "Soirées rooftop", Events, "house"],
  ["texts", "Texts", "Textes", Texts, "settings"], ["photos", "Photos", "Photos", Photos, "settings"], ["sync", "Airbnb, Booking", "Airbnb, Booking", Sync, "settings"], ["settings", "Settings", "Réglages", Settings, "settings"],
  ["team", "Team", "Équipe", Team, "owner"],
];

export default function AdminApp() {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem("admin-lang") || "fr"; } catch { return "fr"; } });
  const [session, setSession] = useState(null); // null while checking, then { user, can, choosePassword, noAccount }
  const [choosing, setChoosing] = useState(false);
  const [tab, setTab] = useState(window.location.hash.slice(1).split("/")[0] || "today");
  const [focus, setFocus] = useState(null); // what to open in the tab: a booking, a guest, "new"
  const [visit, setVisit] = useState(0); // choosing a tab again starts it afresh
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
  const enter = useCallback(() => call("/session").then(setSession, () => setSession({ user: null })), []);
  useEffect(() => { enter(); }, [enter]);

  /** Shows a message. Errors arrive as objects, good news as text. */
  const say = useCallback((what, good = false) => {
    if (what?.code === "signed_out" || what?.code === "choose_password") { enter(); return; }
    const text = typeof what === "string" ? what : explain(what, tr);
    setToast({ text, good });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 5000);
  }, [tr, enter]);
  const open = useCallback((id, what = null) => { setTab(id); setFocus(what); setVisit((n) => n + 1); history.replaceState(null, "", "#" + id); window.scrollTo(0, 0); }, []);
  // On a phone the menu scrolls sideways: keep the current tab in sight.
  const menu = useRef(null);
  useEffect(() => { const li = menu.current?.querySelector("[aria-current]")?.parentElement; if (li) menu.current.scrollTo({ left: li.offsetLeft - 16 }); }, [tab, session]);
  /** Asks in the page. Resolves to the values typed, or null. */
  const [question, setQuestion] = useState(null);
  const ask = useCallback((q) => new Promise((resolve) => setQuestion({ ...q, answer: (v) => { setQuestion(null); resolve(v); } })), []);
  const value = useMemo(() => ({ lang, say, open, ask, me: session?.user, can: session?.can || [] }), [lang, say, open, ask, session]);

  const login = (body) => call("/login", "POST", body).then(enter);
  const logout = () => call("/logout", "POST", {}).finally(() => { setToast(null); setChoosing(false); enter(); });
  if (!session) return <div className="min-h-screen bg-foam" />;
  if (!session.user) return <Login onLogin={login} noAccount={session.noAccount} tr={tr} />;
  if (session.choosePassword || choosing)
    return <ChoosePassword tr={tr} forced={session.choosePassword} onCancel={session.choosePassword ? logout : () => setChoosing(false)} onSave={(body) => call("/password", "POST", body).then(enter).then(() => { setChoosing(false); say(tr("Password changed", "Mot de passe modifié"), true); })} />;

  const tabs = TABS.filter(([, , , , permission]) => session.can.includes(permission));
  const [shownTab, , , Tab] = tabs.find(([id]) => id === tab) || tabs[0];
  return (
    <Context.Provider value={value}>
      <div className="min-h-screen bg-foam text-ink lg:grid lg:grid-cols-[220px_1fr]">
        <aside className="bg-ink text-foam lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-4 p-4 lg:block">
            <Logo className="h-6 w-auto text-xl" />
            <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-sm lg:mt-3 lg:justify-start">
              <button type="button" onClick={() => setChoosing(true)} title={tr("Change my password", "Changer mon mot de passe")} className="font-semibold underline lg:w-full lg:text-start">{session.user.name}</button>
              <button type="button" onClick={() => setLang(lang === "fr" ? "en" : "fr")} className="underline">{lang === "fr" ? "English" : "Français"}</button>
              <a href="/" target="_blank" rel="noreferrer" className="underline">{tr("Site", "Site")}</a>
              <button type="button" onClick={logout} className="underline">{tr("Sign out", "Quitter")}</button>
            </div>
          </div>
          <nav aria-label="Back office"><ul ref={menu} className="relative flex overflow-x-auto px-2 pb-2 lg:block">{tabs.map(([id, en, fr]) => (
            <li key={id}><button type="button" onClick={() => open(id)} aria-current={shownTab === id ? "page" : undefined} className="w-full whitespace-nowrap rounded px-3 py-2 text-start text-[15px] hover:bg-foam/10 aria-[current]:bg-sun aria-[current]:font-bold aria-[current]:text-ink">{tr(en, fr)}</button></li>
          ))}</ul></nav>
        </aside>
        <main className="min-w-0 p-4 md:p-8"><Tab key={shownTab + visit} focus={focus} /></main>
      </div>
      {question && <AskDialog {...question} />}
      <p role="status" className={toast ? `pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded px-5 py-3 font-semibold shadow-xl ${toast.good ? "bg-glass text-white" : "bg-clay text-white"}` : "sr-only"}>{toast?.text}</p>
    </Context.Provider>
  );
}
