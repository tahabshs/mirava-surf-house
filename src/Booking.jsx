import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { X, Check } from "lucide-react";
import { T, rooms, addons } from "./data.js";
export default function Booking({ lang, onClose }) {
  const t = T.b[lang];
  const [s, setS] = useState(0);
  const [f, setF] = useState({
    in: "",
    out: "",
    g: 2,
    prof: "intl",
    room: "dorm",
    add: [],
    pay: "dep",
  });
  const [err, setErr] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const n =
    f.in && f.out ? Math.round((new Date(f.out) - new Date(f.in)) / 864e5) : 0;
  const min = f.prof === "intl" ? 4 : 2;
  const room = rooms.find((r) => r.id === f.room);
  const total = useMemo(() => {
    const base =
      f.room === "dorm" ? room.price * f.g : room.price * Math.ceil(f.g / 2);
    return (
      n * base +
      f.add.reduce((a, id) => a + addons.find((x) => x.id === id).p * f.g, 0)
    );
  }, [f, n, room]);
  const next = () => {
    if (s === 0 && n < min) {
      setErr(t.bad);
      return;
    }
    setErr("");
    setS(s + 1);
  };
  const fld =
    "w-full bg-transparent border-b border-gold/50 py-2 outline-none focus:border-gold text-ivory";
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] bg-ocean/95 overflow-y-auto text-ivory"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-w-xl mx-auto p-6 min-h-full">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-4xl">{t.t}</h2>
          <button onClick={onClose} aria-label={t.close}>
            <X />
          </button>
        </div>
        {s === 0 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <label className="text-xs">
                {t.in}
                <input
                  type="date"
                  className={fld}
                  value={f.in}
                  onChange={(e) => set("in", e.target.value)}
                />
              </label>
              <label className="text-xs">
                {t.out}
                <input
                  type="date"
                  className={fld}
                  value={f.out}
                  min={f.in}
                  onChange={(e) => set("out", e.target.value)}
                />
              </label>
            </div>
            <label className="text-xs block">
              {t.g}
              <input
                type="number"
                min="1"
                max="12"
                className={fld}
                value={f.g}
                onChange={(e) => set("g", Math.max(1, +e.target.value || 1))}
              />
            </label>
            <div className="flex gap-2">
              {["intl", "ma"].map((p) => (
                <button
                  key={p}
                  onClick={() => set("prof", p)}
                  className={`flex-1 py-3 border ${f.prof === p ? "bg-gold text-ocean border-gold" : "border-gold/40"}`}
                >
                  {t[p]}
                </button>
              ))}
            </div>
            <p className="text-sm text-mist">
              {t.min}: {min} {t.nights}. {t.chk}
            </p>
            <div className="flex gap-2">
              {rooms.map((r) => (
                <button
                  key={r.id}
                  onClick={() => set("room", r.id)}
                  className={`flex-1 py-3 border ${f.room === r.id ? "bg-gold text-ocean border-gold" : "border-gold/40"}`}
                >
                  {r.id === "dorm" ? t.sh : t.pr}
                </button>
              ))}
            </div>
          </div>
        )}
        {s === 1 && (
          <div className="space-y-2">
            <h3 className="text-2xl mb-2">{t.opts}</h3>
            {addons.map((a) => {
              const on = f.add.includes(a.id);
              return (
                <button
                  key={a.id}
                  onClick={() =>
                    set(
                      "add",
                      on ? f.add.filter((x) => x !== a.id) : [...f.add, a.id],
                    )
                  }
                  className={`w-full flex justify-between p-3 border ${on ? "border-gold bg-teal" : "border-gold/30"}`}
                >
                  <span>{a.n[lang]}</span>
                  <span>€{a.p}</span>
                </button>
              );
            })}
          </div>
        )}
        {s === 2 && (
          <div className="space-y-4">
            <h3 className="text-2xl">{t.sum}</h3>
            <ul className="text-sm space-y-1 text-mist">
              <li>
                {f.in} → {f.out} ({n} {t.nights})
              </li>
              <li>
                {f.g} · {t[f.prof]} · {f.room === "dorm" ? t.sh : t.pr}
              </li>
              {f.add.map((id) => (
                <li key={id}>{addons.find((a) => a.id === id).n[lang]}</li>
              ))}
            </ul>
            <p className="text-3xl font-serif">
              {t.tot}: €{total}
            </p>
            <div className="flex gap-2">
              {["dep", "full"].map((p) => (
                <button
                  key={p}
                  onClick={() => set("pay", p)}
                  className={`flex-1 py-3 border ${f.pay === p ? "bg-gold text-ocean border-gold" : "border-gold/40"}`}
                >
                  {p === "dep" ? t.dep : t.full} · €
                  {p === "dep" ? Math.round(total * 0.3) : total}
                </button>
              ))}
            </div>
          </div>
        )}
        {s === 3 && (
          <div className="text-center py-16">
            <Check className="mx-auto text-gold mb-4" size={48} />
            <p className="text-2xl font-serif">{t.ok}</p>
          </div>
        )}
        {err && (
          <p role="alert" className="text-terra mt-3">
            {err}
          </p>
        )}
        {s < 3 && (
          <div className="flex gap-3 mt-8">
            {s > 0 && (
              <button
                onClick={() => setS(s - 1)}
                className="px-6 py-3 border border-gold/40"
              >
                {t.back}
              </button>
            )}
            <button
              onClick={s === 2 ? () => setS(3) : next}
              className="flex-1 py-3 bg-gold text-ocean font-semibold"
            >
              {s === 2 ? t.pay : t.next}
            </button>
          </div>
        )}
        <p className="text-xs text-mist mt-6">{T.demo[lang]}</p>
      </div>
    </motion.div>
  );
}
