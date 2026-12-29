// Prepares the throwaway house. Refuses any folder that is not a temporary one.
import { tmpdir } from "node:os";
import path from "node:path";

if (!path.resolve(process.env.DATA_DIR || "").startsWith(path.resolve(tmpdir()))) throw new Error("Only for throwaway folders");
const { insert, now, saveSetting } = await import("../../server/db.js");
const { hashPassword } = await import("../../server/accounts.js");
const { addDays, todayHere } = await import("../../shared/stay.js");

const [kind, people] = process.argv.slice(2);
for (const [role, [login, password]] of Object.entries(JSON.parse(people))) insert("users", { login, name: `${login} ${role.toLowerCase()}`, role, password: await hashPassword(password), created: now() });

const L = (en, fr, ar) => ({ en, fr, ar });
if (kind === "second") {
  for (const [k, v] of Object.entries({
    houseName: L("Casa Olas Surf Lodge", "Casa Olas Surf Lodge", "دار الموج"), shortName: L("Casa Olas", "Casa Olas", "دار الموج"),
    place: L("Imsouane", "Imsouane", "إمسوان"), area: L("Essaouira", "Essaouira", "الصويرة"), address: L("12 Bay Road, Imsouane, Morocco", "12 route de la Baie, Imsouane, Maroc", "12 طريق الخليج، إمسوان، المغرب"),
    airport: L("Essaouira Mogador airport (ESU)", "l’aéroport Essaouira Mogador (ESU)", "مطار الصويرة موكادور"), byCar: L("Leave the N1 at Tamri.", "Quittez la N1 à Tamri.", "اترك الطريق الوطنية 1 عند تامري."),
    beachTrip: L("three minutes on foot", "trois minutes à pied", "ثلاث دقائق مشيًا"), seaLatitude: 30.8, seaLongitude: -9.9, currency: "EUR", timeZone: "Atlantic/Canary", bookingLetters: "OLA",
    logoMark: "", logoWord: "", shareImage: "", email: "hola@casaolas.test", whatsapp: "212600000000", facebook: "https://www.facebook.com/casaolas",
  })) saveSetting(k, v);
  insert("events", { date: addDays(todayHere(), 4), time: "20:00", title: L("Live oud", "Oud en direct", "عود مباشر"), text: L("Sunset set", "Au coucher du soleil", "عند الغروب") });
}
process.exit(0);
