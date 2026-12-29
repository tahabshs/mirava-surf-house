import { useState } from "react";
import { Globe, Lock, Wrench } from "lucide-react";
import { addDays, eachNight, nightsBetween } from "../../shared/stay.js";
import { Btn, call, Field, Head, nameOf, shortDate, Status, StatusSign, statusTone, useAdmin, useCarefulSave, useLoad, useStatusName, useTr } from "./kit.jsx";

/** Packs stays into as few rows as possible, one bed or room per row. */
function lanes(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => a.start.localeCompare(b.start))) for (let u = 0; u < it.units; u++) {
    const row = rows.find((r) => r.at(-1).end <= it.start);
    if (row) row.push(it); else rows.push([it]);
  }
  return rows;
}

/** Nights nobody booked here: another platform, a closure, or works. */
const CLOSED = {
  outside: ["Airbnb, Booking", "Airbnb, Booking", "bg-ink/75 text-white", Globe],
  closed: ["Closed by the house", "Fermé par la maison", "bg-[repeating-linear-gradient(135deg,#c3cccd_0_5px,#e3e8e8_5px_10px)]", Lock],
  maintenance: ["Maintenance", "Travaux", "bg-[repeating-linear-gradient(135deg,#e9c3b3_0_5px,#f6e4db_5px_10px)]", Wrench],
};
const kindOf = (block) => (block.feed_id ? "outside" : block.kind);

/** Closes places, or changes what was closed. */
function BlockForm({ block, rooms, done, close }) {
  const tr = useTr();
  const { lang, say, ask } = useAdmin();
  const careful = useCarefulSave();
  const [x, setX] = useState(block);
  const [bad, setBad] = useState("");
  const fields = [
    { k: "room_id", label: tr("Room", "Chambre"), type: "select", options: rooms.map((r) => [r.id, nameOf(r.name, lang)]) }, { k: "start", label: tr("From", "Du"), type: "date" }, { k: "end", label: tr("Free again on", "De nouveau libre le"), type: "date" },
    { k: "units", label: tr("How many beds or rooms", "Nombre de lits ou de chambres"), type: "number" }, { k: "kind", label: tr("Why", "Motif"), type: "select", options: [["closed", tr("Closed by the house", "Fermé par la maison")], ["maintenance", tr("Maintenance", "Travaux")]] }, { k: "reason", label: tr("Details", "Précisions") },
  ];
  const save = (e) => { e.preventDefault(); careful("/blocks" + (x.id ? "/" + x.id : ""), x.id ? "PUT" : "POST", x).then((ok) => ok && done(tr("Saved", "Enregistré")), (error) => { setBad(error.data?.field || ""); say(error); }); };
  const reopen = async () => { if (await ask({ title: tr("Reopen these dates?", "Rouvrir ces dates ?"), text: `${shortDate(x.start, lang)} – ${shortDate(x.end, lang)}`, yes: tr("Reopen", "Rouvrir") })) call("/blocks/" + x.id, "DELETE").then(() => done(tr("Open again", "De nouveau ouvert")), say); };
  return (
    <form onSubmit={save} className="mb-5 rounded border-2 border-ink bg-white p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{fields.map((f) => <Field key={f.k} f={f} bad={bad === f.k} value={x[f.k]} onChange={(v) => setX((o) => ({ ...o, [f.k]: v }))} />)}</div>
      <div className="mt-4 flex flex-wrap gap-2"><Btn type="submit">{x.id ? tr("Save", "Enregistrer") : tr("Close these dates", "Fermer ces dates")}</Btn><Btn tone="plain" onClick={close}>{tr("Never mind", "Laisser")}</Btn>{x.id && <Btn tone="danger" className="ms-auto" onClick={reopen}>{tr("Reopen", "Rouvrir")}</Btn>}</div>
    </form>
  );
}

export default function Calendar() {
  const tr = useTr();
  const { lang, open, say } = useAdmin();
  const statusName = useStatusName();
  const [from, setFrom] = useState(null);
  const [c, reload] = useLoad("/calendar" + (from ? "?from=" + from : ""));
  const [block, setBlock] = useState(null);
  if (!c) return null;
  const days = eachNight(c.from, c.to);
  const at = (d) => Math.max(0, Math.min(days.length, nightsBetween(c.from, d)));
  const edit = (b) => { setBlock({ id: b.id, room_id: b.room_id, start: b.start, end: b.end, units: b.units, kind: b.kind, reason: b.reason }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const grid = { gridTemplateColumns: `var(--names) repeat(${days.length},1fr)` };
  const name = "sticky left-0 z-10 bg-white pe-2 text-start";
  const moves = (title, list) => <div className="grid items-center border-t border-ink/10 py-1 text-center text-xs" style={grid}><span className={name}>{title}</span>{list.map((n, i) => <span key={i} className={n ? "font-bold" : "text-ink/60"}>{n || "·"}</span>)}</div>;

  const bar = (it, key) => {
    const [a, z] = [at(it.start), at(it.end)];
    const [en, fr, tone, Sign] = it.booking ? [] : CLOSED[kindOf(it)];
    const what = it.booking ? statusName(it.status) : tr(en, fr);
    const label = it.booking ? it.name : it.reason || what;
    const look = `absolute flex h-7 items-center gap-1 overflow-hidden rounded px-1.5 text-start text-xs font-semibold ${it.booking ? statusTone(it.status) : tone}`;
    const box = { left: `${(a / days.length) * 100}%`, width: `calc(${((z - a) / days.length) * 100}% - 2px)` };
    const inside = <>{it.booking ? <StatusSign value={it.status} /> : <Sign size={13} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}<span className="truncate">{label}</span></>;
    const title = `${label} (${what}), ${shortDate(it.start, lang)} – ${shortDate(it.end, lang)}`;
    if (it.feed_id) return <span key={key} title={title} style={box} className={look}>{inside}</span>;
    return <button key={key} type="button" title={title} aria-label={title} onClick={() => (it.booking ? open("bookings", it.id) : edit(it))} style={box} className={look}>{inside}</button>;
  };
  return (
    <>
      <Head title={tr("Calendar", "Calendrier")}>
        <Btn tone="plain" aria-label={tr("Four weeks earlier", "Quatre semaines plus tôt")} onClick={() => setFrom(addDays(c.from, -28))}>←</Btn><Btn tone="plain" onClick={() => setFrom(null)}>{tr("Today", "Aujourd’hui")}</Btn><Btn tone="plain" aria-label={tr("Four weeks later", "Quatre semaines plus tard")} onClick={() => setFrom(addDays(c.from, 28))}>→</Btn>
        <Btn tone="plain" onClick={() => setBlock({ room_id: c.rooms[0]?.id, start: c.from, end: addDays(c.from, 1), units: 1, kind: "closed", reason: "" })}>{tr("Close beds or a room", "Fermer des lits ou une chambre")}</Btn><Btn onClick={() => open("bookings", "new")}>{tr("New booking", "Nouvelle réservation")}</Btn>
      </Head>
      {block && <BlockForm key={block.id || "new"} block={block} rooms={c.rooms} close={() => setBlock(null)} done={(text) => { setBlock(null); reload(); say(text, true); }} />}
      <div className="overflow-x-auto rounded bg-white p-4 [--names:6.5rem] md:[--names:9rem]"><div className="min-w-[1000px]">
        <div className="grid pb-1 text-center text-xs" style={grid}><span className={name} />{days.map((d) => <span key={d} className={[0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) ? "font-bold text-clay" : ""}>{shortDate(d, lang).split(" ").map((x) => <span key={x} className="block leading-tight">{x}</span>)}</span>)}</div>
        {moves(tr("Guests arriving", "Clients arrivant"), c.moves.arrivals)}
        {moves(tr("Guests leaving", "Clients partant"), c.moves.departures)}
        {c.rooms.map((r) => {
          const items = [...c.bookings.filter((b) => b.room_id === r.id).map((b) => ({ ...b, booking: true })), ...c.blocks.filter((b) => b.room_id === r.id && (!b.echo || b.uncovered_since))];
          return (
            <div key={r.id} className="mt-3 border-t border-ink/25 pt-2">
              <div className="grid items-center text-center text-xs" style={grid}><strong className={`${name} text-sm`}>{nameOf(r.name, lang)}{!r.active && <span className="block text-xs font-normal">{tr("closed for booking", "fermée à la réservation")}</span>}</strong>{r.free.map((n, i) => <span key={i} className={`mx-px rounded py-1 ${n === 0 ? "bg-clay text-white" : n < r.units ? "bg-sun/60" : "bg-foam"}`}>{n}</span>)}</div>
              <div className="ms-[var(--names)] mt-1 space-y-1">{lanes(items).map((row, i) => <div key={i} className="relative h-7">{row.map(bar)}</div>)}</div>
            </div>
          );
        })}
      </div></div>
      <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <li>{tr("Numbers: free beds or rooms", "Chiffres : lits ou chambres libres")}</li>
        {["REQUESTED", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "NO_SHOW"].map((s) => <li key={s}><Status value={s} /></li>)}
        {Object.entries(CLOSED).map(([k, [en, fr, tone, Sign]]) => <li key={k}><span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${tone}`}><Sign size={12} strokeWidth={2.5} aria-hidden="true" />{tr(en, fr)}</span></li>)}
      </ul>
    </>
  );
}
