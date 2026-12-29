// A second, invented house, described in the settings only: nothing of the first one may be left anywhere.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { code, guest, serve } from "./test-setup.js";
import { LANGS } from "../shared/langs.js";
import { PAGES, pageMeta, parsePath } from "../shared/pages.js";
import { formatMoney, PROPERTY, putWords, wordsOf } from "../shared/property.js";
import { addDays, dateHere, todayHere } from "../shared/stay.js";
import { content } from "../src/i18n/content.js";
import { pages } from "../src/i18n/pages.js";

const L = (en, fr, ar) => ({ en, fr, ar });
/** Every name, address and place of the first house, in Latin and Arabic letters. */
const FIRST = /mirava|tamraght|agadir|aourir|taghazout|tisaliouine|ميرافا|تمراغت|أكادير|أورير|تغازوت|تيسالويين/i;
const HOUSE = {
  houseName: L("Casa Olas Surf Lodge", "Casa Olas Surf Lodge", "دار الموج"), shortName: L("Casa Olas", "Casa Olas", "دار الموج"),
  place: L("Imsouane", "Imsouane", "إمسوان"), area: L("Essaouira", "Essaouira", "الصويرة"), address: L("12 Bay Road; Imsouane, Morocco", "12 route de la Baie, Imsouane, Maroc", "12 طريق الخليج، إمسوان، المغرب"),
  airport: L("Essaouira Mogador airport (ESU)", "l’aéroport Essaouira Mogador (ESU)", "مطار الصويرة موكادور"), byCar: L("Leave the N1 at Tamri.", "Quittez la N1 à Tamri.", "اترك الطريق الوطنية 1 عند تامري."), beachTrip: L("three minutes on foot", "trois minutes à pied", "ثلاث دقائق مشيًا"),
  latitude: 30.84, longitude: -9.82, seaLatitude: 30.8, seaLongitude: -9.9, currency: "EUR", timeZone: "Atlantic/Canary", languages: ["fr", "ar"], bookingLetters: "OLA",
  logoMark: "", logoWord: "", shareImage: "", email: "hola@casaolas.test", phone: "+212 600 00 00 00", facebook: "https://www.facebook.com/casaolas", company: { name: "Casa Olas SARL" },
};
let web, db, admin;
const put = (body) => web.put("/api/admin/settings", body, admin);
const flat = (node) => (typeof node === "string" ? [node] : Object.values(node).flatMap(flat));

before(async () => { web = await serve(); db = await import("./db.js"); admin = { cookie: await web.as("ADMIN") }; assert.equal((await put(HOUSE)).status, 200); });
after(() => web.close());

test("no source file names the house, except its starting settings", () => {
  // The encryption label and the names of database files stay: changing them would lose data.
  const allowed = ["`mirava ${use}`", "mirava.db", "|mirava-\\d)"];
  const files = (dir) => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(js|jsx|css|html)$/.test(f) && !/\.test\.js$|test-setup/.test(f) ? [p] : []; });
  const left = ["src", "server", "shared"].flatMap(files).concat("index.html").filter((f) => !f.endsWith(path.join("shared", "property.js")))
    .flatMap((f) => readFileSync(f, "utf8").split("\n").map((line, i) => [f, i + 1, allowed.reduce((s, a) => s.replaceAll(a, ""), line)]).filter(([, , line]) => FIRST.test(line)));
  assert.deepEqual(left.map(([f, n, line]) => `${f}:${n} ${line.trim().slice(0, 90)}`), []);
});

test("every text, title and description speaks of the second house", () => {
  for (const lang of LANGS) {
    const words = wordsOf(HOUSE, lang);
    const all = [...flat(content[lang]), ...flat(pages[lang])].map((t) => putWords(t, words)).concat(Object.keys(PAGES).flatMap((p) => Object.values(pageMeta(p, lang, { property: HOUSE }))));
    assert.deepEqual(all.filter((t) => FIRST.test(t) || /\{(house|houseFull|place|area|addressLine|airport|byCar|beachTrip|currencyName)\}/.test(t)), []);
    assert.ok(all.some((t) => t.includes(words.house)) && all.some((t) => t.includes(words.place)));
  }
  assert.equal(putWords("Soirée de {house}, plage de {place}, {n} nuits", { house: "Casa Olas", place: "Imsouane" }), "Soirée de Casa Olas, plage d’Imsouane, {n} nuits");
});

test("the first answer of each address: names, languages, address card, sitemap", async () => {
  const { renderHtml, sitemap } = await import("./site.js");
  const template = readFileSync("index.html", "utf8");
  for (const page of [...Object.keys(PAGES), "admin", "lost"]) for (const lang of ["fr", "ar"]) {
    const html = renderHtml(template, page === "admin" ? "/admin" : `/${lang}/${page}`, "https://casaolas.test");
    assert.ok(!FIRST.test(html), page + html.match(FIRST));
    if (page !== "admin") assert.match(html, new RegExp(`<html lang="${lang}"`));
  }
  const home = renderHtml(template, "/", "https://casaolas.test");
  assert.match(home, /<div id="root"><div class="first-look"><span class="display">[^<]*Olas/); // shown before any script
  assert.match(home, /<html lang="fr"/); // the main language
  assert.ok(!/hreflang="en"/.test(home) && /hreflang="x-default" href="https:\/\/casaolas.test\/fr"/.test(home));
  const card = JSON.parse(home.match(/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual([card.name, card.address.addressLocality, card.geo.latitude, card.currenciesAccepted, card.sameAs], ["Casa Olas Surf Lodge", "Imsouane", 30.84, "EUR", ["https://www.facebook.com/casaolas"]]);
  assert.match(home, /rel="icon" href="data:image\/svg/); // no logo: the first letter of the name
  assert.ok(!/\/en[/<]/.test(sitemap("https://casaolas.test")));
  db.saveSetting("texts", { fr: { "seo.home.0": "Dormir à {place}" } });
  assert.match(renderHtml(template, "/fr", "https://casaolas.test"), /<title>Dormir à Imsouane<\/title>/);
  db.saveSetting("texts", {});
});

test("booking numbers, e-mails, calendar files and exports carry the second house", async () => {
  const { createManual } = await import("./bookings.js");
  const { exportFeed, newToken, stayCalendar } = await import("./ical.js");
  const room = db.get("SELECT * FROM rooms ORDER BY id");
  const b = createManual({ ...guest, guests: 1, lang: "en", roomId: room.id, arrival: addDays(todayHere(), 5), departure: addDays(todayHere(), 7) }, "Tester");
  assert.match(b.ref, /^OLA-/);
  assert.equal(b.lang, "fr"); // English is not offered here
  const [mail] = db.all("SELECT * FROM outbox");
  assert.match(mail.subject, /Votre séjour à Casa Olas est confirmé/);
  assert.match(mail.html, /CASA OLAS<\/td>[\s\S]*360 EUR[\s\S]*12 route de la Baie, Imsouane, Maroc/);
  const { mailBooking } = await import("./mail.js");
  for (const lang of ["fr", "ar"]) for (const kind of ["requested", "confirmed", "rejected", "cancelled", "changed", "expired", "reminder", "house_request", "house_cancelled"]) mailBooking(kind, { ...b, lang, arrival: addDays(b.arrival, lang === "ar" ? 1 : 0), paid: 0, balance: b.total, refund_due: 0 });
  const mails = db.all("SELECT * FROM outbox");
  assert.equal(mails.length, 19);
  db.insert("feeds", { room_id: room.id, channel: "Airbnb", url: "", units: 1, token: newToken() });
  const files = [...mails.flatMap((m) => [m.subject, m.html, m.message_id]), stayCalendar(b), exportFeed(db.get("SELECT token FROM feeds").token)];
  for (const f of files) assert.ok(!FIRST.test(f) && !/\{\w+\}/.test(f), f.match(FIRST)?.[0] || f.match(/\{\w+\}/)?.[0]);
  assert.match(stayCalendar({ ...b, lang: "en" }), /LOCATION:12 Bay Road\\; Imsouane\\, Morocco/);
  const csv = await web.get("/api/admin/export/bookings.csv", admin);
  assert.match(csv.headers.get("content-disposition"), /casa-olas-reservations\.csv/);
  assert.match(await csv.text(), /Total TTC \(EUR\)/);
  assert.equal((await (await web.get("/api/site")).json()).rules.euroRate, 0); // prices are in euros already
});

test("the day changes at the house, not in Morocco", () => {
  const lateEvening = new Date("2027-07-10T23:30:00Z"); // 00:30 in the Canaries and in Morocco
  assert.equal(dateHere(lateEvening), "2027-07-11");
  db.saveSetting("timeZone", "America/Lima");
  assert.equal(dateHere(lateEvening), "2027-07-10");
  db.saveSetting("timeZone", "Atlantic/Canary");
});

test("calendar times are read at the house's own hour, and repeating events are refused", async () => {
  const { parseCalendar } = await import("./ical.js");
  const read = (...lines) => parseCalendar(["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:1", ...lines, "END:VEVENT", "END:VCALENDAR"].join("\r\n")).map((e) => [e.start, e.end]);
  assert.deepEqual(read("DTSTART;VALUE=DATE:20270704", "DTEND;VALUE=DATE:20270706"), [["2027-07-04", "2027-07-06"]]);
  assert.deepEqual(read("DTSTART:20270703T233000Z", "DTEND:20270706T090000Z"), [["2027-07-04", "2027-07-06"]]); // half past midnight in the Canaries
  assert.deepEqual(read("DTSTART;TZID=Europe/Paris:20270704T160000", "DTEND;TZID=Europe/Paris:20270706T100000"), [["2027-07-04", "2027-07-06"]]);
  assert.throws(() => read("DTSTART;VALUE=DATE:20270704", "RRULE:FREQ=WEEKLY"), code("calendar_repeats"));
  assert.throws(() => read("DTSTART;VALUE=DATE:20270704", "RRULE:FREQ=WEEKLY;UNTIL=20991231"), code("calendar_repeats"));
  assert.deepEqual(read("DTSTART;VALUE=DATE:20200704", "RRULE:FREQ=WEEKLY;UNTIL=20201231T000000Z"), [["2020-07-04", "2020-07-05"]]); // long over
});

test("settings that would break the site are refused, and the currency is fixed by the first real booking", async () => {
  for (const [k, v] of Object.entries({ currency: "XXA", timeZone: "Mars/Base", languages: [], bookingLetters: "1", country: "Morocco", logoMark: "https://elsewhere.test/x.png", facebook: "https://facebook.com.evil.test/x", tiktok: "javascript:alert(1)", latitude: 91, shortName: L("", "", "") })) {
    const r = await put({ [k]: v });
    assert.deepEqual([k, r.status, (await r.json()).field], [k, 400, k]);
  }
  assert.equal((await put({ languages: ["fr", "fr"] })).status, 400);
  assert.equal((await put({ latitude: "", longitude: "" })).status, 200);
  assert.equal(db.settings().latitude, null);
  assert.equal((await put({ currency: "MAD" })).status, 200); // only test bookings so far
  db.run("UPDATE bookings SET test=0");
  const refused = await put({ currency: "EUR", phone: "1" });
  assert.deepEqual([refused.status, (await refused.json()).error, db.settings().currency, db.settings().phone], [409, "currency_locked", "MAD", HOUSE.phone]);
  assert.equal((await put({ currency: "MAD", phone: "1" })).status, 200);
});

test("amounts are written the same way everywhere", () => {
  assert.equal(formatMoney(4320, "en", "MAD"), "4,320 MAD");
  assert.equal(formatMoney(4320, "fr", "MAD").replace(/\s/g, " "), "4 320 MAD");
  assert.match(formatMoney(4320, "ar", "MAD"), /^4.320 درهم$/);
  assert.match(formatMoney(4320, "ar", "EUR"), /EUR$/);
});

test("the first house is only a starting point", () => {
  assert.deepEqual(Object.keys(PROPERTY).filter((k) => !Object.hasOwn(db.settings(), k)), []);
  assert.deepEqual(parsePath("/fr/rooms"), { lang: "fr", page: "rooms" });
});
