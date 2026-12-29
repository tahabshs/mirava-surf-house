import { useEffect, useMemo, useState } from "react";
import { eachNight } from "../../shared/stay.js";
import { explain } from "./errors.jsx";
import { Btn, call, Field, inputClass, money, nameOf, shortDate, useAdmin, useCan, useLoad, useTr } from "./kit.jsx";

/** One line per activity and day on screen; one line per activity and quantity for the server. */
const toRows = (lines) => lines.filter((l) => l.type === "extra").flatMap((l) => l.days.map((day) => ({ id: l.id, day, qty: l.qty })));
function toExtras(rows) {
  const groups = {};
  for (const r of rows) (groups[`${r.id}|${r.qty}`] ||= { id: r.id, qty: r.qty, days: [] }).days.push(r.day);
  return Object.values(groups);
}

/** Moves or changes a stay. The new price comes from the server and is shown before anything is saved. */
export default function ChangeStay({ booking: b, rooms, onSaved, close }) {
  const tr = useTr();
  const { lang, say } = useAdmin();
  const handlesMoney = useCan()("money");
  const [activities] = useLoad("/activities");
  const [x, setX] = useState({ arrival: b.arrival, departure: b.departure, guests: b.guests, roomId: b.room_id, profile: b.profile, price: "new", reason: "" });
  const [rows, setRows] = useState(null); // null: activities untouched
  const [plan, setPlan] = useState(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = rows ?? toRows(b.lines);
  const days = useMemo(() => (x.departure > x.arrival ? [...eachNight(x.arrival, x.departure), x.departure] : []), [x.arrival, x.departure]);
  const body = { ...x, ...(rows && { extras: toExtras(rows.filter((r) => days.includes(r.day))) }) };
  const key = JSON.stringify({ ...body, reason: "" });
  useEffect(() => {
    let on = true;
    setPlan(null);
    const timer = setTimeout(() => call(`/bookings/${b.id}/preview`, "POST", JSON.parse(key)).then((p) => { if (on) { setPlan(p); setProblem(""); } }, (e) => on && setProblem(explain(e, tr))), 250);
    return () => { on = false; clearTimeout(timer); };
  }, [key, b.id, tr]);
  const set = (k) => (v) => setX((o) => ({ ...o, [k]: v }));
  const row = (i, change) => setRows(shown.map((r, j) => (j === i ? { ...r, ...change } : r)));
  const save = (e) => {
    e.preventDefault();
    setBusy(true);
    call(`/bookings/${b.id}/change`, "POST", { ...body, expected: plan.total }).then((fresh) => { onSaved(fresh); close(); say(tr("Saved", "Enregistré"), true); }, (error) => { say(error); setProblem(explain(error, tr)); }).finally(() => setBusy(false));
  };
  const same = plan && plan.total === b.total && !rows && !plan.dropped.length && ["arrival", "departure", "guests", "profile"].every((k) => x[k] === b[k]) && x.roomId === b.room_id;
  const fields = [
    { k: "arrival", label: tr("Arrival", "Arrivée"), type: "date" }, { k: "departure", label: tr("Departure", "Départ"), type: "date" }, { k: "guests", label: tr("Guests", "Personnes"), type: "number" },
    { k: "roomId", label: tr("Room", "Chambre"), type: "select", options: rooms.filter((r) => r.active || r.id === b.room_id).map((r) => [r.id, nameOf(r.name, lang)]) },
    { k: "profile", label: tr("Profile", "Profil"), type: "select", options: [["international", tr("International", "International")], ["moroccan", tr("Moroccan", "Marocain")]] },
  ];
  const known = new Map([...(activities || []).filter((a) => a.active), ...b.lines.filter((l) => l.type === "extra")].map((a) => [a.id, nameOf(a.name, lang)]));
  return (
    <form onSubmit={save} className="mt-6 rounded border-2 border-glass bg-foam/60 p-5">
      <h3 className="text-lg font-bold">{tr("Change the stay", "Modifier le séjour")}</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{fields.map((f) => <Field key={f.k} f={{ ...f, id: "ch-" + f.k }} value={x[f.k]} onChange={set(f.k)} />)}</div>

      <h4 className="mt-6 font-semibold">{tr("Activities", "Activités")}</h4>
      <ul className="mt-2 space-y-2">{shown.map((r, i) => (
        <li key={i} className="flex flex-wrap items-center gap-2">
          <select aria-label={tr("Activity", "Activité")} value={r.id} onChange={(e) => row(i, { id: Number(e.target.value) })} className={inputClass + " !w-60"}>{[...known].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
          <select aria-label={tr("Day", "Jour")} value={r.day} onChange={(e) => row(i, { day: e.target.value })} className={`${inputClass} !w-36 ${days.includes(r.day) ? "" : "!border-clay"}`}>{[...new Set([...days, r.day])].sort().map((d) => <option key={d} value={d}>{shortDate(d, lang)}</option>)}</select>
          <input type="number" min="1" max="12" aria-label={tr("How many", "Combien")} value={r.qty} onChange={(e) => row(i, { qty: Number(e.target.value) })} className={inputClass + " !w-20"} />
          <button type="button" className="text-sm underline" onClick={() => setRows(shown.filter((_, j) => j !== i))}>{tr("Remove", "Retirer")}</button>
          {!days.includes(r.day) && <span className="text-sm font-semibold text-clay">{tr("outside the stay: will be removed", "hors du séjour : sera retirée")}</span>}
        </li>
      ))}</ul>
      {known.size > 0 && days.length > 0 && <Btn tone="plain" className="mt-3" onClick={() => setRows([...shown, { id: [...known.keys()][0], day: days[Math.min(1, days.length - 1)], qty: b.guests }])}>{tr("Add an activity", "Ajouter une activité")}</Btn>}

      <div className="mt-6 grid gap-6 border-t border-ink/20 pt-5 lg:grid-cols-2">
        <div>
          <p className="text-sm">{tr("Price now:", "Prix actuel :")} {money(b.total)}</p>
          <p role="status" className="mt-1 min-h-9 text-2xl font-bold">{plan ? money(plan.total) : <span className="text-base font-semibold text-clay">{problem}</span>}</p>
          {handlesMoney && plan && plan.priced !== b.total && (
            <fieldset className="mt-2 space-y-1"><legend className="sr-only">{tr("Which price?", "Quel prix ?")}</legend>
              {[["new", tr(`Use the new price: ${money(plan.priced)}`, `Appliquer le nouveau prix : ${money(plan.priced)}`)], ["keep", tr(`Keep the agreed price: ${money(b.total)}`, `Garder le prix convenu : ${money(b.total)}`)]].map(([v, l]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="price" checked={x.price === v} onChange={() => set("price")(v)} className="h-4 w-4 accent-ink" />{l}</label>)}
            </fieldset>
          )}
          {plan?.toReturn > 0 && <p className="mt-2 font-semibold text-clay">{tr(`${money(plan.toReturn)} to give back to the guest`, `${money(plan.toReturn)} à rendre au client`)}</p>}
        </div>
        <Field f={{ k: "reason", id: "ch-reason", label: tr("Why? (kept in the history)", "Pourquoi ? (gardé dans l’historique)") }} value={x.reason} onChange={set("reason")} />
      </div>
      <p className="mt-4 text-sm">{b.email ? tr("The guest receives the new details by e-mail.", "Le client reçoit les nouveaux détails par e-mail.") : tr("No e-mail address: tell the guest yourself.", "Pas d’adresse e-mail : prévenez le client vous-même.")}</p>
      <div className="mt-4 flex gap-2"><Btn type="submit" disabled={!plan || busy || same}>{tr("Save the change", "Enregistrer la modification")}</Btn><Btn tone="plain" onClick={close}>{tr("Leave as it is", "Ne rien changer")}</Btn></div>
    </form>
  );
}
