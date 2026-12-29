// Every e-mail is stored first, in the same transaction as what it tells, then sent. A mail server that is down for
// a while delays messages; it does not lose them. What cannot be sent within two days is reported to the team.
import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { all, get, now, run, settings } from "./db.js";
import { env } from "./env.js";
import { logError } from "./log.js";
import { depositStillDue, fail } from "./bookings.js";
import { domain, houseName, money, words } from "./property.js";
import { putWords } from "../shared/property.js";
import { addDays, hourHere, todayHere } from "../shared/stay.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const locale = { en: "en-GB", fr: "fr-FR", ar: "ar-MA" };
const date = (d, lang) => new Date(d + "T00:00:00Z").toLocaleDateString(locale[lang], { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const COPY = {
  en: {
    hi: "Hello", checkIn: "Check-in", arrival: "Arrival", departure: "Departure", guests: "Guests", ref: "Reference", total: "Total", paid: "Paid", balance: "To pay on arrival", deposit: "Deposit requested", ask: "To hold your stay, please send the deposit. We will contact you to arrange it.", back: "Refund due", open: "Open my booking", bye: "See you by the ocean,\nThe {house} team", test: "This is a test booking. No room is reserved.",
    form: "Fill in the check-in form on your booking page if you have not done so yet, and bring an identity document for each guest.", papers: "Bring an identity document for each guest: Moroccan law asks us to see it.",
    confirmed: ["Your stay at {house} is confirmed", "Your place by the ocean is ready."],
    requested: ["We received your booking request", "We are holding your place while we check the details. We will answer by e-mail or WhatsApp very soon."],
    cancelled: ["Your booking is cancelled", "Your booking at {house} has been cancelled. If a refund is due, the house will contact you to send it back."],
    rejected: ["We cannot take your request", "We are sorry: we could not accept these dates. Nothing is due. Other dates or another room may be free, and we would be glad to help you find them."],
    changed: ["Your booking has changed", "Here are the new details of your stay. If something is not right, answer this e-mail."],
    reminder: ["Your stay starts soon", "We are getting your place ready. Answer this e-mail to tell us when you will arrive."],
    expired: ["Your booking request has ended", "We could not confirm your request in time, so the place is no longer held. You are welcome to choose new dates."],
  },
  fr: {
    hi: "Bonjour", checkIn: "Heure d’arrivée", arrival: "Arrivée", departure: "Départ", guests: "Voyageurs", ref: "Référence", total: "Total", paid: "Payé", balance: "À régler sur place", deposit: "Acompte demandé", ask: "Pour garantir votre séjour, merci d’envoyer l’acompte. Nous vous contacterons pour l’organiser.", back: "Remboursement dû", open: "Voir ma réservation", bye: "À bientôt face à l’océan,\nL’équipe {house}", test: "Ceci est une réservation de test. Aucune chambre n’est réservée.",
    form: "Si ce n’est pas encore fait, remplissez la fiche d’arrivée sur la page de votre réservation, et apportez une pièce d’identité par voyageur.", papers: "Apportez une pièce d’identité par voyageur : la loi marocaine nous demande de la vérifier.",
    confirmed: ["Votre séjour à {house} est confirmé", "Votre place face à l’océan est prête."],
    requested: ["Nous avons reçu votre demande", "Nous gardons votre place le temps de vérifier les détails. Réponse très bientôt par e-mail ou WhatsApp."],
    cancelled: ["Votre réservation est annulée", "Votre réservation à {house} a été annulée. Si un remboursement est dû, la maison vous contacte pour vous le rendre."],
    rejected: ["Nous ne pouvons pas accepter votre demande", "Nous sommes désolés : nous n’avons pas pu accepter ces dates. Rien n’est dû. D’autres dates ou une autre chambre sont peut-être libres, et nous vous aiderons volontiers à les trouver."],
    changed: ["Votre réservation a changé", "Voici les nouveaux détails de votre séjour. Si quelque chose ne va pas, répondez à cet e-mail."],
    reminder: ["Votre séjour commence bientôt", "Nous préparons votre place. Répondez à cet e-mail pour nous donner votre heure d’arrivée."],
    expired: ["Votre demande a expiré", "Nous n’avons pas pu confirmer votre demande à temps, la place n’est donc plus gardée. Vous pouvez choisir de nouvelles dates."],
  },
  ar: {
    hi: "مرحبًا", checkIn: "وقت الدخول", arrival: "الوصول", departure: "المغادرة", guests: "الضيوف", ref: "المرجع", total: "المجموع", paid: "المدفوع", balance: "يُؤدى عند الوصول", deposit: "التسبيق المطلوب", ask: "لضمان إقامتك، نرجو إرسال التسبيق. سنتصل بك لترتيب ذلك.", back: "المبلغ المستحق لك", open: "عرض حجزي", bye: "إلى اللقاء قرب المحيط،\nفريق {house}", test: "هذا حجز تجريبي. لم تُحجز أي غرفة.",
    form: "إن لم تفعل بعد، املأ استمارة الوصول في صفحة حجزك، وأحضر وثيقة هوية لكل مسافر.", papers: "أحضر وثيقة هوية لكل مسافر، فالقانون المغربي يلزمنا بالتحقق منها.",
    confirmed: ["تم تأكيد إقامتك في {house}", "مكانك أمام المحيط جاهز."],
    requested: ["توصلنا بطلب حجزك", "نحتفظ بمكانك ريثما نتحقق من التفاصيل. سنجيبك قريبًا عبر البريد أو واتساب."],
    cancelled: ["تم إلغاء حجزك", "أُلغي حجزك في {house}. إذا كان هناك مبلغ مستحق لك فسيتصل بك البيت لإعادته."],
    rejected: ["لا يمكننا قبول طلبك", "نعتذر، لم نتمكن من قبول هذه التواريخ. لا يترتب عليك أي مبلغ. قد تتوفر تواريخ أخرى أو غرفة أخرى ويسعدنا أن نساعدك في إيجادها."],
    changed: ["تغيّر حجزك", "إليك التفاصيل الجديدة لإقامتك. إذا كان هناك خطأ فأجب على هذه الرسالة."],
    reminder: ["إقامتك تبدأ قريبًا", "نحن نجهّز مكانك. أجب على هذه الرسالة لتخبرنا بساعة وصولك."],
    expired: ["انتهت صلاحية طلبك", "لم نتمكن من تأكيد طلبك في الوقت المناسب، ولم يعد المكان محجوزًا. يمكنك اختيار تواريخ جديدة."],
  },
};
const HOUSE = {
  house_request: "Nouvelle demande à confirmer",
  house_cancelled: "Annulation par le client",
};

/** How to reach the house, under every message. */
const contacts = () => { const s = settings(); return [s.phone, s.whatsapp && `WhatsApp +${s.whatsapp}`, s.email].filter(Boolean).join("  ·  "); };
const small = (dir, text) => (text ? `<p dir="${dir}" style="margin:18px 0 0;font-size:13px;color:#33545c">${esc(text)}</p>` : "");

const layout = ({ lang, title, intro, rows, extra, button, foot, note }) => `<!doctype html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><body style="margin:0;background:#e8f2ee;font-family:Arial,sans-serif;color:#04222b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:100%;background:#ffffff">
<tr><td style="background:#04222b;color:#ffb071;padding:22px 30px;font-size:20px;font-weight:bold;letter-spacing:3px">${esc(words(lang).house.toUpperCase())}</td></tr>
<tr><td style="padding:30px">
${note ? `<p style="background:#ffb071;padding:10px 14px;margin:0 0 20px">${esc(note)}</p>` : ""}
<h1 style="font-size:25px;line-height:1.25;margin:0 0 14px">${esc(title)}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 22px">${esc(intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:9px 0;border-top:1px solid #d5e3dd;color:#33545c">${esc(k)}</td><td align="${lang === "ar" ? "left" : "right"}" style="padding:9px 0;border-top:1px solid #d5e3dd;font-weight:bold">${esc(v)}</td></tr>`).join("")}</table>
${extra ? `<p style="background:#e8f2ee;padding:14px 16px;margin:22px 0 0;font-size:15px;line-height:1.6;white-space:pre-line">${esc(extra)}</p>` : ""}
${button ? `<p style="margin:26px 0 0"><a href="${esc(button[1])}" style="display:inline-block;background:#ffb071;color:#04222b;padding:14px 26px;text-decoration:none;font-weight:bold">${esc(button[0])}</a></p>` : ""}
${foot ? `<p style="margin:26px 0 0;line-height:1.6;white-space:pre-line">${esc(foot)}</p>` : ""}
</td></tr></table>
${small("ltr", contacts())}${small("auto", `${words(lang).houseFull}, ${words(lang).addressLine}`)}
</td></tr></table></body></html>`;

/** Links in e-mails never come from a request: a visitor could choose them. Without SITE_URL they point to this computer. */
const publicBase = env.siteUrl || env.localUrl;

const TRY_FOR = 48 * 36e5;
const later = (ms) => new Date(Date.now() + ms).toISOString();
/** `once` names a message that must never be written twice, such as a reminder. */
export function queueMail({ to, subject, html, replyTo = null, booking = null, kind = "", once = null }) {
  if (!to) return;
  run("INSERT OR IGNORE INTO outbox (created, recipient, reply_to, subject, html, booking_id, kind, once, message_id, next_try, expires) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    now(), to, replyTo, subject.replace(/[\r\n]+/g, " "), html, booking, kind, once, `<${randomBytes(12).toString("hex")}@${domain}>`, now(), later(TRY_FOR));
}

export function mailBooking(kind, b) {
  const house = kind.startsWith("house_");
  const lang = house ? "fr" : b.lang;
  const t = COPY[lang];
  const rows = [
    [t.ref, b.ref], [t.arrival, date(b.arrival, lang)], [t.departure, date(b.departure, lang)], [t.guests, b.guests],
    ...b.lines.map((l) => [l.type === "promo" ? l.code : l.name[lang] + (l.days ? ` × ${l.qty * l.days.length}` : ""), money(l.amount, lang)]),
    [t.total, money(b.total, lang)],
  ];
  if (kind === "reminder" && settings().checkIn) rows.splice(2, 0, [t.checkIn, settings().checkIn]);
  if (kind === "cancelled" || kind === "house_cancelled") rows.push([t.paid, money(b.paid, lang)], [t.back, money(b.refund_due, lang)]);
  else if (b.status === "CONFIRMED") rows.push([t.paid, money(b.paid, lang)], ...(depositStillDue(b) ? [[t.deposit, money(depositStillDue(b), lang)]] : []), [t.balance, money(b.balance - depositStillDue(b), lang)]);
  if (house) {
    rows.push(["Client", b.name], ["E-mail", b.email], ["Téléphone", b.phone], ...(b.notes ? [["Message", b.notes]] : []));
    const title = HOUSE[kind];
    queueMail({ booking: b.id, kind, to: settings().email, replyTo: b.email || null, subject: `${b.test ? "[TEST] " : ""}${title} · ${b.ref}`, html: layout({ lang, title, intro: `${b.name}, ${date(b.arrival, lang)}`, rows, button: ["Ouvrir le back-office", `${publicBase}/admin`] }) });
    return;
  }
  const [title, intro] = t[kind].map((text) => putWords(text, words(lang)));
  const arriving = ["confirmed", "reminder"].includes(kind) ? " " + (settings().onlineCheckin ? t.form : t.papers) : "";
  queueMail({
    booking: b.id, kind, once: kind === "reminder" ? `reminder ${b.id} ${b.arrival}` : null,
    to: b.email, replyTo: settings().email || null, subject: `${b.test ? "[TEST] " : ""}${title} · ${b.ref}`,
    html: layout({ lang, title, intro: `${t.hi} ${b.name}. ${intro}${arriving}`, rows, extra: depositStillDue(b) ? settings().paymentInfo[lang] || t.ask : "", button: [t.open, `${publicBase}/${lang}/booking?ref=${b.ref}&key=${b.token}`], foot: putWords(t.bye, words(lang)), note: b.test ? t.test : "" }),
  });
}

export const mailMessage = (m) =>
  queueMail({ kind: "message", to: settings().email, replyTo: m.email, subject: m.subject, html: layout({ lang: "fr", title: m.subject, intro: "Message reçu depuis le site.", rows: Object.entries(m.fields), button: null }) });

/** Guests are reminded once per arrival date, during the day, unless they heard from us in the last two days. */
export function sendReminders() {
  const s = settings();
  const hour = hourHere();
  if (!s.reminderDays || hour < 9 || hour >= 20) return;
  const today = todayHere();
  const soon = all(`SELECT * FROM stays WHERE status='CONFIRMED' AND test=? AND email<>'' AND arrival>? AND arrival<=?
    AND NOT EXISTS (SELECT 1 FROM outbox WHERE once='reminder ' || stays.id || ' ' || stays.arrival)
    AND NOT EXISTS (SELECT 1 FROM booking_events e WHERE e.booking_id=stays.id AND e.action IN ('created','confirmed','changed') AND e.at>?)`, s.mode === "live" ? 0 : 1, today, addDays(today, s.reminderDays), later(-48 * 36e5));
  soon.forEach((b) => mailBooking("reminder", b));
}

/* ---------- sending ---------- */

const MINUTE = 6e4;
const WAITS = [1, 5, 15, 60, 180, 360, 720].map((m) => m * MINUTE); // after a message was refused
const LONGEST_PAUSE = 15 * MINUTE; // when the server itself does not answer
const isLocal = env.smtp && ["localhost", "127.0.0.1"].includes(env.smtp.host);
const transport = env.smtp && nodemailer.createTransport({
  host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, auth: { user: env.smtp.user, pass: env.smtp.pass },
  requireTLS: env.smtp.port !== 465 && !isLocal, // the password never travels in clear
  connectionTimeout: 15e3, greetingTimeout: 15e3, socketTimeout: 45e3,
});
const plain = (html) => html.replace(/<(style|head)[\s\S]*?<\/\1>/g, "").replace(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2: $1").replace(/<\/(p|tr|h1)>/g, "\n").replace(/<\/td>/g, "  ").replace(/<[^>]+>/g, "")
  .replace(/&(amp|lt|gt|quot);/g, (_, c) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[c]).replace(/\n\s*\n+/g, "\n\n").trim();

/** No connection, or a wrong password: nothing is wrong with the message itself. */
const isServerProblem = (e) => /^(CONN|AUTH|EHLO|HELO|STARTTLS)/i.test(e.command || "");
/** This address does not exist. Sending limits also answer 5xx, but they pass. */
const isRefusedForGood = (e) => e.command === "RCPT TO" && e.responseCode >= 500 && !/5\.4\.5|quota|limit/i.test(e.response || e.message);

let pause = { until: 0, length: 0, reason: null };
async function sendWaiting() {
  run("UPDATE outbox SET gave_up=? WHERE sent IS NULL AND gave_up IS NULL AND expires<=?", now(), now());
  if (!transport || Date.now() < pause.until) return;
  for (let n = 0; n < 40; n++) {
    const m = get("SELECT * FROM outbox WHERE sent IS NULL AND gave_up IS NULL AND next_try<=? ORDER BY id LIMIT 1", now());
    if (!m) return;
    // Written down before sending: if this computer stops halfway, the message waits for its next turn.
    run("UPDATE outbox SET tries=tries+1, next_try=? WHERE id=?", later(WAITS[Math.min(m.tries, WAITS.length - 1)]), m.id);
    try {
      await transport.sendMail({ messageId: m.message_id, from: { name: houseName(), address: env.smtp.from }, to: m.recipient, replyTo: m.reply_to || undefined, subject: m.subject, html: m.html, text: plain(m.html) });
      run("UPDATE outbox SET sent=?, error=NULL WHERE id=?", now(), m.id);
      pause = { until: 0, length: 0, reason: null };
    } catch (error) {
      const reason = String(error.message).slice(0, 300);
      if (isServerProblem(error)) {
        run("UPDATE outbox SET tries=?, next_try=?, error=? WHERE id=?", m.tries, m.next_try, reason, m.id);
        const length = Math.min(LONGEST_PAUSE, pause.length * 2 || MINUTE / 2);
        pause = { length, until: Date.now() + length, reason: error.code === "EAUTH" ? "password" : "unreachable" };
        return;
      }
      run("UPDATE outbox SET error=?, gave_up=? WHERE id=?", reason, isRefusedForGood(error) ? now() : null, m.id);
    }
  }
}

/** Sends what is due. One round at a time: whoever asks during a round waits for that same round. */
let round = null;
export const flushMail = () => (round ||= sendWaiting().catch((error) => logError("Mail queue", error)).finally(() => { round = null; }));
export const mailResting = () => round;

/* ---------- what the team sees ---------- */

export const mailReady = () => Boolean(transport);
/** "Sent" means that our mail server took the message. Nobody can know from here whether the guest received it. */
export function mailStatus() {
  const { waiting, oldest } = get("SELECT COUNT(*) waiting, MIN(created) oldest FROM outbox WHERE sent IS NULL AND gave_up IS NULL");
  return {
    configured: mailReady(), waiting, late: Boolean(oldest) && Date.parse(oldest) < Date.now() - 15 * MINUTE, problem: pause.reason,
    failed: mailReady() ? all("SELECT o.id, o.subject, o.kind, o.booking_id, b.name, b.phone FROM outbox o LEFT JOIN bookings b ON b.id=o.booking_id WHERE o.gave_up IS NOT NULL AND o.sent IS NULL AND o.aside=0 ORDER BY o.id DESC LIMIT 20") : [],
  };
}
const unsent = (id) => get("SELECT id FROM outbox WHERE id=? AND sent IS NULL AND gave_up IS NOT NULL", Number(id) || 0)?.id || fail("not_found", 404);
export const tryMailAgain = (id) => { run("UPDATE outbox SET gave_up=NULL, aside=0, tries=0, error=NULL, next_try=?, expires=? WHERE id=?", now(), later(TRY_FOR), unsent(id)); pause = { until: 0, length: 0, reason: null }; };
export const setMailAside = (id) => run("UPDATE outbox SET aside=1 WHERE id=?", unsent(id));
/** Copies of e-mails hold guests' private links: they are kept for three months. */
export const purgeMail = () => run("DELETE FROM outbox WHERE COALESCE(sent, gave_up)<?", later(-90 * 864e5));
