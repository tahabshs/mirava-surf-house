// Money received and given back outside the site, written down by the team. No money ever moves from here.
// Lines are only added (the database refuses changes); a mistake is cancelled by a second, opposite line.
import { all, get, insert, now, settings, transaction } from "./db.js";
import { byId, fail, text } from "./bookings.js";
import { logEvent } from "./history.js";
import { isDate, todayInMorocco } from "../shared/stay.js";

const LARGEST = 10_000_000;
export const paymentMethods = () => ["cash", "transfer", ...settings().paymentMethods];

/** What can still be received without a written reason. Nothing more is owed once a stay is off. */
const owed = (b) => (["CANCELLED", "REJECTED", "EXPIRED"].includes(b.status) ? 0 : Math.max(0, b.total - b.paid));

function readLine(input) {
  const { amount, method } = input;
  const paidOn = input.paidOn || todayInMorocco();
  if (!Number.isInteger(amount) || amount < 1 || amount > LARGEST) fail("amount");
  if (!isDate(paidOn) || paidOn > todayInMorocco()) fail("paid_on");
  if (!paymentMethods().includes(method)) fail("method");
  return { amount, method, paid_on: paidOn, reference: text(input.reference, 120), note: text(input.note, 500) };
}
/** Same checks for every line, on figures read inside the transaction. */
const write = (id, author, work) => transaction(() => {
  const line = work(byId(id));
  insert("payments", { booking_id: id, created: now(), author, ...line });
  logEvent(id, line.corrects ? "correction" : line.kind, author, { amount: line.amount, reason: line.adjustment || (line.corrects ? line.note : "") });
  return byId(id);
});

/** `adjustment` is the written reason for accepting more than what is owed. */
export function recordPayment(b, input, author) {
  const line = readLine(input);
  const adjustment = text(input.adjustment, 300);
  return write(b.id, author, (fresh) => {
    if (fresh.status === "REQUESTED") fail("not_confirmed", 409);
    if (line.amount > owed(fresh) && !adjustment) fail("over_total", 409, { max: owed(fresh) });
    return { ...line, kind: input.kind === "deposit" ? "deposit" : "payment", adjustment: line.amount > owed(fresh) ? adjustment : "" };
  });
}

/** Written down after the team has given the money back. */
export function recordRefund(b, input, author) {
  const line = readLine(input);
  return write(b.id, author, (fresh) => {
    if (line.amount > fresh.paid) fail("over_paid", 409, { max: fresh.paid });
    return { ...line, amount: -line.amount, kind: "refund" };
  });
}

/** Cancels one line with an opposite one. Both stay visible. */
export function correctLine(b, input, author) {
  const note = text(input.note, 500);
  if (note.length < 3) fail("reason");
  return write(b.id, author, (fresh) => {
    const line = get("SELECT * FROM payments WHERE id=? AND booking_id=?", Number(input.payment) || 0, b.id) || fail("not_found", 404);
    if (line.corrects || get("SELECT id FROM payments WHERE corrects=?", line.id)) fail("corrected", 409);
    if (fresh.paid - line.amount < 0) fail("refund_first", 409); // the money was already given back
    return { amount: -line.amount, kind: line.kind, method: line.method, reference: line.reference, paid_on: line.paid_on, note, corrects: line.id, adjustment: line.amount < 0 ? note : "" };
  });
}

export const paymentsOf = (id) => all("SELECT * FROM payments WHERE booking_id=? ORDER BY id", id);
