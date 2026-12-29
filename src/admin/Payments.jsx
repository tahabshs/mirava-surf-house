import { useState } from "react";
import { todayHere } from "../../shared/stay.js";
import { Btn, call, Field, currency, money, PaymentStatus, shortDate, useAdmin, useCan, useTr } from "./kit.jsx";

const KINDS = { payment: ["Payment", "Paiement"], deposit: ["Deposit", "Acompte"], refund: ["Refund", "Remboursement"] };
const METHODS = { cash: ["Cash", "Espèces"], transfer: ["Bank transfer", "Virement"], card: ["Card", "Carte"], other: ["Other", "Autre"] };
/** The house's own methods keep the name it gave them. */
export const methodName = (k, tr) => (METHODS[k] ? tr(...METHODS[k]) : k);
const blank = () => ({ kind: "payment", amount: "", paidOn: todayHere(), method: "cash", reference: "", note: "", adjustment: "" });

/** Money received and given back for one booking. The site records it; it never moves money. */
export default function Payments({ booking: b, onSaved }) {
  const tr = useTr();
  const { lang, say, ask } = useAdmin();
  const handlesMoney = useCan()("money");
  const [line, setLine] = useState(blank);
  const [over, setOver] = useState(null); // what was still owed, once an amount went above it
  const [busy, setBusy] = useState(false);
  const word = (list, k) => (list[k] ? tr(...list[k]) : k);
  const send = (action, body) => {
    setBusy(true);
    return call(`/bookings/${b.id}/${action}`, "POST", body)
      .then((x) => { setLine(blank()); setOver(null); onSaved(x); say(tr("Saved", "Enregistré"), true); }, (error) => { if (error.code !== "over_total") return say(error); if (handlesMoney) setOver(error.data.max); return say(money ? error : tr(`Only ${money(error.data.max)} is owed. Ask an administrator to accept more.`, `Seulement ${money(error.data.max)} sont dus. Demandez à un administrateur pour accepter plus.`)); })
      .finally(() => setBusy(false));
  };
  const save = (e) => { e.preventDefault(); send(line.kind === "refund" ? "refund" : "payment", { ...line, amount: Number(line.amount) }); };
  const correct = async (p) => {
    const answer = await ask({ title: tr(`Cancel this line of ${money(p.amount)}?`, `Annuler cette ligne de ${money(p.amount)} ?`), text: tr("It stays visible, and an opposite line is added.", "Elle reste visible et une ligne opposée est ajoutée."), fields: [{ k: "note", label: tr("Why?", "Pourquoi ?"), required: true }], yes: tr("Add the correction", "Ajouter la correction") });
    if (answer) send("correct", { payment: p.id, note: answer.note });
  };
  const corrected = new Set(b.payments.map((p) => p.corrects).filter(Boolean));
  const fields = [
    { k: "kind", label: tr("Type", "Type"), type: "select", options: Object.keys(KINDS).filter((k) => k !== "refund" || (handlesMoney && b.paid > 0)).map((k) => [k, word(KINDS, k)]) },
    { k: "amount", label: tr(`Amount in ${currency()}`, `Montant en ${currency()}`), type: "number" },
    { k: "paidOn", label: tr("Date", "Date"), type: "date" },
    { k: "method", label: tr("Method", "Mode"), type: "select", options: b.methods.map((m) => [m, methodName(m, tr)]) },
    { k: "reference", label: tr("Reference", "Référence") },
    { k: "note", label: tr("Note", "Note") },
    ...(over !== null && line.kind !== "refund" ? [{ k: "adjustment", wide: true, label: tr(`Only ${money(over)} is owed. Why accept more?`, `Seulement ${money(over)} sont dus. Pourquoi accepter plus ?`) }] : []),
  ];
  return (
    <section className="mt-8 border-t border-ink/20 pt-5">
      <h3 className="flex flex-wrap items-center gap-3 text-lg font-bold">{tr("Payments", "Paiements")}<PaymentStatus value={b.payment_status} /></h3>
      <p className="mt-1 text-sm text-ink/75">{tr("Write down money you received or gave back yourself. Nothing is charged or refunded from here.", "Notez l’argent que vous avez reçu ou rendu vous-même. Rien n’est débité ni remboursé d’ici.")}</p>
      {b.payments.length > 0 && (
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
          <thead><tr>{[tr("Date", "Date"), tr("Type", "Type"), tr("Method", "Mode"), tr("Reference and note", "Référence et note"), tr("Written by", "Noté par"), currency(), ""].map((h, i) => <th key={i} className={`pb-1.5 pe-4 ${i === 5 ? "text-end" : "text-start"}`}>{h}</th>)}</tr></thead>
          <tbody>{b.payments.map((p) => (
            <tr key={p.id} className={`border-t border-ink/15 align-top ${corrected.has(p.id) ? "text-ink/65 line-through" : ""}`}>
              <td className="whitespace-nowrap py-2 pe-4">{shortDate(p.paid_on, lang)}</td>
              <td className="py-2 pe-4">{word(KINDS, p.kind)}{p.corrects && ` (${tr("correction", "correction")})`}</td>
              <td className="py-2 pe-4">{methodName(p.method, tr)}</td>
              <td className="py-2 pe-4">{[p.reference, p.note, p.adjustment !== p.note && p.adjustment].filter(Boolean).join(" · ")}</td>
              <td className="py-2 pe-4">{p.author}</td>
              <td className="whitespace-nowrap py-2 pe-4 text-end font-semibold">{money(p.amount)}</td>
              <td className="py-2 text-end">{handlesMoney && !p.corrects && !corrected.has(p.id) && <button type="button" disabled={busy} className="underline" onClick={() => correct(p)}>{tr("Correct", "Corriger")}</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {b.status === "REQUESTED" ? <p className="mt-4 font-semibold">{tr("Confirm the request before recording a payment.", "Confirmez la demande avant de noter un paiement.")}</p> : (
        <form onSubmit={save} className="mt-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">{fields.map((f) => <Field key={f.k} f={f} value={line[f.k]} onChange={(v) => setLine((x) => ({ ...x, [f.k]: v }))} />)}</div>
          <Btn type="submit" className="mt-4" disabled={busy || !line.amount || (over !== null && line.kind !== "refund" && Number(line.amount) > over && !line.adjustment.trim())}>{line.kind === "refund" ? tr("Record the refund", "Noter le remboursement") : tr("Record the payment", "Noter le paiement")}</Btn>
        </form>
      )}
    </section>
  );
}
