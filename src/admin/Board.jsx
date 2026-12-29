import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { call, Empty, Head, nameOf, shortDate, useAdmin, useCan, useLoad, usePlaceName, useTr } from "./kit.jsx";

/** Beds and rooms by number: who sleeps there, what has to be cleaned, and a note for the next person. */
export default function Board() {
  const tr = useTr();
  const { lang, open, say, ask } = useAdmin();
  const mayName = useCan()("house");
  const placeName = usePlaceName();
  const [rooms, , setRooms] = useLoad("/board");
  const [only, setOnly] = useState(false);
  if (!rooms) return null;
  const save = (p, body) => call("/places/" + p.id, "PUT", body).then(setRooms, say);
  const write = async (p, kind) => {
    const a = await ask({
      title: placeName(p.label, kind), yes: tr("Save", "Enregistrer"), start: { note: p.note, label: p.label },
      fields: [{ k: "note", label: tr("Note for the team", "Note pour l’équipe"), type: "area", hint: tr("Example: the lamp does not work", "Exemple : la lampe ne marche pas") }, ...(mayName ? [{ k: "label", required: true, label: tr("Number or name", "Numéro ou nom") }] : [])],
    });
    if (a) save(p, { note: a.note, ...(mayName && a.label !== p.label && { label: a.label }) });
  };
  const dirty = rooms.reduce((n, r) => n + r.places.filter((p) => p.state === "TO_CLEAN").length, 0);
  const about = (r) => [r.arriving > 0 && tr(`${r.arriving} expected today`, `${r.arriving} attendu(s) aujourd’hui`), r.closed > 0 && tr(`${r.closed} closed`, `${r.closed} fermé(s)`), !r.active && tr("closed for booking", "fermée à la réservation")].filter(Boolean).join(", ");
  return (
    <>
      <Head title={tr("Housekeeping", "Ménage")}><label className="flex items-center gap-2 rounded border border-ink/30 bg-white px-3.5 py-2 text-sm font-semibold"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} className="h-4 w-4 accent-ink" />{tr("Only what needs cleaning", "Seulement ce qui est à nettoyer")} ({dirty})</label></Head>
      <p className="-mt-3 mb-6 max-w-3xl text-ink/85">{tr("A bed or room turns to “To clean” by itself when its guest checks out. Numbers are given at check-in.", "Un lit ou une chambre passe seul en « À nettoyer » quand son client part. Les numéros se donnent à l’arrivée.")}</p>
      {only && !dirty && <Empty>{tr("Everything is ready.", "Tout est prêt.")}</Empty>}
      <div className="space-y-8">{rooms.map((r) => {
        const places = r.places.filter((p) => !only || p.state === "TO_CLEAN");
        if (!places.length) return null;
        return (
          <section key={r.id}>
            <h2 className="mb-3 text-lg font-bold">{nameOf(r.name, lang)}{about(r) && <span className="ms-3 text-base font-normal">{about(r)}</span>}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{places.map((p) => {
              const clean = p.state === "READY";
              return (
                <li key={p.id} className={`flex flex-col rounded p-3.5 ${clean ? "bg-white" : "bg-sun"}`}>
                  <h3 className="text-lg font-bold">{placeName(p.label, r.kind)}</h3>
                  <p className="flex items-center gap-1 text-sm font-semibold">{clean ? <Check size={15} strokeWidth={3} aria-hidden="true" className="text-glass" /> : <Sparkles size={15} aria-hidden="true" />}{clean ? tr("Ready", "Prêt") : tr("To clean", "À nettoyer")}</p>
                  {p.guest ? <button type="button" onClick={() => open("bookings", p.guest.id)} className="mt-2 text-start text-sm"><span className="font-semibold underline">{p.guest.name}</span> <span className="block">{tr("until", "jusqu’au")} {shortDate(p.guest.departure, lang)}</span></button> : <p className="mt-2 text-sm">{tr("Free", "Libre")}</p>}
                  {p.note && <p className="mt-2 whitespace-pre-line text-sm">{p.note}</p>}
                  <div className="mt-auto pt-3">
                    <button type="button" onClick={() => save(p, { state: clean ? "TO_CLEAN" : "READY" })} className={`flex w-full items-center justify-center gap-1.5 rounded px-2 py-2.5 text-sm font-semibold ${clean ? "border border-ink/30 hover:border-ink" : "bg-ink text-white hover:bg-glass"}`}>
                      {clean ? tr("Report as dirty", "Signaler sale") : <><Check size={15} strokeWidth={3} aria-hidden="true" />{tr("It is clean", "C’est propre")}</>}
                    </button>
                    <button type="button" onClick={() => write(p, r.kind)} className="mt-2 w-full text-center text-sm underline">{p.note ? tr("Change the note", "Modifier la note") : tr("Add a note", "Ajouter une note")}</button>
                  </div>
                </li>
              );
            })}</ul>
          </section>
        );
      })}</div>
    </>
  );
}
