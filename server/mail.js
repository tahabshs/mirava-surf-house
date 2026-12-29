// Every e-mail is stored first, then sent. Nothing is lost if the mail server is down or not set up yet.
import nodemailer from "nodemailer";
import { all, get, insert, now, run, settings } from "./db.js";
import { env } from "./env.js";
import { depositStillDue } from "./bookings.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const locale = { en: "en-GB", fr: "fr-FR", ar: "ar-MA" };
const date = (d, lang) => new Date(d + "T00:00:00Z").toLocaleDateString(locale[lang], { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const money = (n, lang) => `${n.toLocaleString(locale[lang])} MAD`;

const COPY = {
  en: {
    hi: "Hello", arrival: "Arrival", departure: "Departure", guests: "Guests", ref: "Reference", total: "Total", paid: "Paid", balance: "To pay on arrival", deposit: "Deposit requested", ask: "To hold your stay, please send the deposit. We will contact you to arrange it.", back: "Refund due", open: "Open my booking", bye: "See you by the ocean,\nThe Mirava team", test: "This is a test booking. No room is reserved.",
    confirmed: ["Your stay at Mirava is confirmed", "Your place by the ocean is ready. Fill in the check-in form before you arrive and you can go straight to the beach."],
    requested: ["We received your booking request", "We are holding your place while we check the details. We will answer by e-mail or WhatsApp very soon."],
    cancelled: ["Your booking is cancelled", "Your booking at Mirava has been cancelled. If a refund is due, the house will contact you to send it back."],
    rejected: ["We cannot take your request", "We are sorry: we could not accept these dates. Nothing is due. Other dates or another room may be free, and we would be glad to help you find them."],
    changed: ["Your booking has changed", "Here are the new details of your stay. If something is not right, answer this e-mail."],
    expired: ["Your booking request has ended", "We could not confirm your request in time, so the place is no longer held. You are welcome to choose new dates."],
  },
  fr: {
    hi: "Bonjour", arrival: "Arrivée", departure: "Départ", guests: "Voyageurs", ref: "Référence", total: "Total", paid: "Payé", balance: "À régler sur place", deposit: "Acompte demandé", ask: "Pour garantir votre séjour, merci d’envoyer l’acompte. Nous vous contacterons pour l’organiser.", back: "Remboursement dû", open: "Voir ma réservation", bye: "À bientôt face à l’océan,\nL’équipe Mirava", test: "Ceci est une réservation de test. Aucune chambre n’est réservée.",
    confirmed: ["Votre séjour à Mirava est confirmé", "Votre place face à l’océan est prête. Remplissez la fiche d’arrivée avant de venir et filez directement à la plage."],
    requested: ["Nous avons reçu votre demande", "Nous gardons votre place le temps de vérifier les détails. Réponse très bientôt par e-mail ou WhatsApp."],
    cancelled: ["Votre réservation est annulée", "Votre réservation à Mirava a été annulée. Si un remboursement est dû, la maison vous contacte pour vous le rendre."],
    rejected: ["Nous ne pouvons pas accepter votre demande", "Nous sommes désolés : nous n’avons pas pu accepter ces dates. Rien n’est dû. D’autres dates ou une autre chambre sont peut-être libres, et nous vous aiderons volontiers à les trouver."],
    changed: ["Votre réservation a changé", "Voici les nouveaux détails de votre séjour. Si quelque chose ne va pas, répondez à cet e-mail."],
    expired: ["Votre demande a expiré", "Nous n’avons pas pu confirmer votre demande à temps, la place n’est donc plus gardée. Vous pouvez choisir de nouvelles dates."],
  },
  ar: {
    hi: "مرحبًا", arrival: "الوصول", departure: "المغادرة", guests: "الضيوف", ref: "المرجع", total: "المجموع", paid: "المدفوع", balance: "يُؤدى عند الوصول", deposit: "التسبيق المطلوب", ask: "لضمان إقامتك، نرجو إرسال التسبيق. سنتصل بك لترتيب ذلك.", back: "المبلغ المستحق لك", open: "عرض حجزي", bye: "إلى اللقاء قرب المحيط،\nفريق ميرافا", test: "هذا حجز تجريبي. لم تُحجز أي غرفة.",
    confirmed: ["تم تأكيد إقامتك في ميرافا", "مكانك أمام المحيط جاهز. املأ استمارة الوصول قبل قدومك لتذهب مباشرة إلى الشاطئ."],
    requested: ["توصلنا بطلب حجزك", "نحتفظ بمكانك ريثما نتحقق من التفاصيل. سنجيبك قريبًا عبر البريد أو واتساب."],
    cancelled: ["تم إلغاء حجزك", "أُلغي حجزك في ميرافا. إذا كان هناك مبلغ مستحق لك فسيتصل بك البيت لإعادته."],
    rejected: ["لا يمكننا قبول طلبك", "نعتذر، لم نتمكن من قبول هذه التواريخ. لا يترتب عليك أي مبلغ. قد تتوفر تواريخ أخرى أو غرفة أخرى ويسعدنا أن نساعدك في إيجادها."],
    changed: ["تغيّر حجزك", "إليك التفاصيل الجديدة لإقامتك. إذا كان هناك خطأ فأجب على هذه الرسالة."],
    expired: ["انتهت صلاحية طلبك", "لم نتمكن من تأكيد طلبك في الوقت المناسب، ولم يعد المكان محجوزًا. يمكنك اختيار تواريخ جديدة."],
  },
};
const HOUSE = {
  house_request: "Nouvelle demande à confirmer",
  house_cancelled: "Annulation par le client",
};

const layout = ({ lang, title, intro, rows, extra, button, foot, note }) => `<!doctype html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><body style="margin:0;background:#e8f2ee;font-family:Arial,sans-serif;color:#04222b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:100%;background:#ffffff">
<tr><td style="background:#04222b;color:#ffb071;padding:22px 30px;font-size:20px;font-weight:bold;letter-spacing:3px">MIRAVA</td></tr>
<tr><td style="padding:30px">
${note ? `<p style="background:#ffb071;padding:10px 14px;margin:0 0 20px">${esc(note)}</p>` : ""}
<h1 style="font-size:25px;line-height:1.25;margin:0 0 14px">${esc(title)}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 22px">${esc(intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:9px 0;border-top:1px solid #d5e3dd;color:#33545c">${esc(k)}</td><td align="${lang === "ar" ? "left" : "right"}" style="padding:9px 0;border-top:1px solid #d5e3dd;font-weight:bold">${esc(v)}</td></tr>`).join("")}</table>
${extra ? `<p style="background:#e8f2ee;padding:14px 16px;margin:22px 0 0;font-size:15px;line-height:1.6;white-space:pre-line">${esc(extra)}</p>` : ""}
${button ? `<p style="margin:26px 0 0"><a href="${esc(button[1])}" style="display:inline-block;background:#ffb071;color:#04222b;padding:14px 26px;text-decoration:none;font-weight:bold">${esc(button[0])}</a></p>` : ""}
${foot ? `<p style="margin:26px 0 0;line-height:1.6;white-space:pre-line">${esc(foot)}</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;

/** Links in e-mails never come from a request: a visitor could choose them. Without SITE_URL they point to this computer. */
const publicBase = env.siteUrl || env.localUrl;

export function queueMail({ to, subject, html, replyTo = null }) {
  if (to) insert("outbox", { created: now(), recipient: to, reply_to: replyTo, subject: subject.replace(/[\r\n]+/g, " "), html });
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
  if (kind === "cancelled" || kind === "house_cancelled") rows.push([t.paid, money(b.paid, lang)], [t.back, money(b.refund_due, lang)]);
  else if (b.status === "CONFIRMED") rows.push([t.paid, money(b.paid, lang)], ...(depositStillDue(b) ? [[t.deposit, money(depositStillDue(b), lang)]] : []), [t.balance, money(b.balance - depositStillDue(b), lang)]);
  if (house) {
    rows.push(["Client", b.name], ["E-mail", b.email], ["Téléphone", b.phone], ...(b.notes ? [["Message", b.notes]] : []));
    const title = HOUSE[kind];
    queueMail({ to: settings().email, replyTo: b.email || null, subject: `${b.test ? "[TEST] " : ""}${title} · ${b.ref}`, html: layout({ lang, title, intro: `${b.name}, ${date(b.arrival, lang)}`, rows, button: ["Ouvrir le back-office", `${publicBase}/admin`] }) });
    return;
  }
  const [title, intro] = t[kind];
  queueMail({
    to: b.email, replyTo: settings().email || null, subject: `${b.test ? "[TEST] " : ""}${title} · ${b.ref}`,
    html: layout({ lang, title, intro: `${t.hi} ${b.name}. ${intro}`, rows, extra: depositStillDue(b) ? settings().paymentInfo[lang] || t.ask : "", button: [t.open, `${publicBase}/${lang}/booking?ref=${b.ref}&key=${b.token}`], foot: t.bye, note: b.test ? t.test : "" }),
  });
}

export const mailMessage = (m) =>
  queueMail({ to: settings().email, replyTo: m.email, subject: m.subject, html: layout({ lang: "fr", title: m.subject, intro: "Message reçu depuis le site.", rows: Object.entries(m.fields), button: null }) });

const MAX_TRIES = 8;
const transport = env.smtp && nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, auth: { user: env.smtp.user, pass: env.smtp.pass } });
let busy = false;
export async function flushMail() {
  if (!transport || busy) return;
  busy = true;
  try {
    // Mail queued long before the server was configured would only confuse people.
    const since = new Date(Date.now() - 864e5).toISOString();
    for (const m of all("SELECT * FROM outbox WHERE sent IS NULL AND tries<? AND created>? ORDER BY id LIMIT 20", MAX_TRIES, since)) {
      try {
        await transport.sendMail({ from: `"Mirava Surfhouse" <${env.smtp.from}>`, to: m.recipient, replyTo: m.reply_to || undefined, subject: m.subject, html: m.html, text: m.html.replace(/<(style|head)[\s\S]*?<\/\1>/g, "").replace(/<\/(p|tr|h1)>/g, "\n").replace(/<\/td>/g, "  ").replace(/<[^>]+>/g, "").replace(/\n\s*\n+/g, "\n\n").trim() });
        run("UPDATE outbox SET sent=?, error=NULL WHERE id=?", now(), m.id);
      } catch (error) {
        run("UPDATE outbox SET tries=tries+1, error=? WHERE id=?", String(error.message).slice(0, 300), m.id);
      }
    }
  } finally {
    busy = false;
  }
}
export const mailStatus = () => ({ configured: Boolean(transport), waiting: get("SELECT COUNT(*) n FROM outbox WHERE sent IS NULL").n });
