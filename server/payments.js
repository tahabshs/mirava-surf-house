// CMI "3D Pay Hosting": the guest pays on the bank's page; the bank then calls us back, signed.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { all, get, insert, now, run, transaction, update } from "./db.js";
import { env } from "./env.js";
import { byId, confirmBooking, fail, freeUnits, recordPayment, refreshPaid } from "./bookings.js";
import { mailBooking } from "./mail.js";

/** Same order as PHP's natcasesort, which the CMI signature relies on. */
function natural(a, b) {
  const split = (s) => s.toUpperCase().match(/\d+|\D+/g) || [];
  const x = split(a), y = split(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const numeric = /^\d/.test(x[i]) && /^\d/.test(y[i]);
    const d = numeric ? Number(x[i]) - Number(y[i]) : x[i] < y[i] ? -1 : x[i] > y[i] ? 1 : 0;
    if (d) return d;
  }
  return x.length - y.length;
}
const escape = (v) => String(v).trim().replaceAll("\\", "\\\\").replaceAll("|", "\\|");
export function cmiHash(fields, storeKey) {
  const names = Object.keys(fields).filter((k) => !["hash", "encoding"].includes(k.toLowerCase())).sort(natural);
  return createHash("sha512").update([...names.map((k) => escape(fields[k])), escape(storeKey)].join("|"), "utf8").digest("base64");
}

/** Fields the browser posts to the bank. */
export function cmiForm(b, base) {
  const attempt = get("SELECT COUNT(*) n FROM payments WHERE booking_id=?", b.id).n + 1;
  const oid = `${b.ref}-${attempt}-${randomBytes(2).toString("hex")}`;
  insert("payments", { booking_id: b.id, oid, created: now(), amount: b.due_now, method: "cmi", status: "started" });
  const back = `${base}/api/pay/cmi/return?ref=${b.ref}&key=${b.token}`;
  const fields = {
    clientid: env.cmi.clientId, storetype: "3D_PAY_HOSTING", trantype: "PreAuth", amount: b.due_now.toFixed(2), currency: "504", oid,
    okUrl: back, failUrl: back, callbackUrl: `${base}/api/pay/cmi/callback`, shopurl: `${base}/${b.lang}`, lang: b.lang, email: b.email, BillToName: b.name, tel: b.phone,
    rnd: randomBytes(12).toString("hex"), hashAlgorithm: "ver3", encoding: "UTF-8", AutoRedirect: "true", refreshtime: "5",
  };
  return { type: "cmi", action: env.cmi.gateway, fields: { ...fields, HASH: cmiHash(fields, env.cmi.storeKey) } };
}

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#039;": "'", "&#39;": "'" };
const unescapeHtml = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v).replace(/&(?:amp|lt|gt|quot|#0?39);/g, (m) => ENTITIES[m])]));

/** Returns the word the bank expects: capture the money, only acknowledge, or refuse. */
export function cmiCallback(body) {
  if (!env.cmi) return "FAILURE";
  const { storeKey } = env.cmi;
  const signature = body.HASH ?? body.hash;
  if (!signature || ![body, unescapeHtml(body)].some((f) => same(cmiHash(f, storeKey), signature))) return "FAILURE";
  return transaction(() => {
    const p = get("SELECT * FROM payments WHERE oid=?", String(body.oid || ""));
    if (!p) return "FAILURE";
    if (p.status === "paid") return "ACTION=POSTAUTH"; // the bank may call twice
    if (p.status === "conflict") return "APPROVED";
    const approved = body.ProcReturnCode === "00" && Math.round(Number(body.amount) * 100) === p.amount * 100;
    const detail = [body.TransId, body.maskedCreditCard, body.ProcReturnCode].filter(Boolean).join(" ").slice(0, 200);
    if (!approved) {
      update("payments", p.id, { status: "failed", detail });
      return "APPROVED";
    }
    const b = byId(p.booking_id);
    const room = get("SELECT * FROM rooms WHERE id=?", b.room_id);
    const stillFree = ["pending", "expired"].includes(b.status) && freeUnits(room, b.arrival, b.departure, { exceptBooking: b.id }) >= b.units;
    if (!stillFree) {
      // Paid after the hold ran out and the bed is gone: authorised but not captured, a person decides.
      update("payments", p.id, { status: "conflict", detail });
      mailBooking("house_conflict", b);
      return "APPROVED";
    }
    update("payments", p.id, { status: "paid", detail });
    refreshPaid(b.id);
    confirmBooking(byId(b.id));
    return "ACTION=POSTAUTH";
  });
}

/** Test mode without a bank contract: the whole flow, with a pretend payment. */
export function demoPayment(b, accept) {
  if (!b.test || b.status !== "pending" || b.hold_until <= now()) fail("not_active", 409);
  if (!accept) return b;
  return transaction(() => {
    recordPayment(b, { amount: b.due_now, method: "demo", detail: "Test, no money moved" });
    return confirmBooking(byId(b.id));
  });
}

/** Money given back is stored as a negative payment. */
export function recordRefund(b, amount, detail) {
  if (!Number.isInteger(amount) || amount < 1 || amount > b.paid) fail("amount");
  transaction(() => {
    recordPayment(b, { amount: -amount, method: "refund", detail });
    run("UPDATE bookings SET refund_due=MAX(0, refund_due-?) WHERE id=?", amount, b.id);
  });
}
export const paymentsOf = (id) => all("SELECT * FROM payments WHERE booking_id=? ORDER BY id", id);
