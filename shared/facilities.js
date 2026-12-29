// What a room can offer. The back office ticks them, the site shows them.
export const FACILITIES = {
  wifi: ["Wi-Fi", "Wi-Fi", "واي فاي"],
  linen: ["Bed linen included", "Draps fournis", "أغطية السرير متوفرة"],
  towels: ["Towels included", "Serviettes fournies", "مناشف متوفرة"],
  locker: ["Private locker", "Casier individuel", "خزانة خاصة بقفل"],
  light: ["Reading light", "Liseuse", "مصباح للقراءة"],
  socket: ["Socket by the bed", "Prise près du lit", "مقبس كهربائي قرب السرير"],
  seaview: ["Sea view", "Vue sur mer", "إطلالة على البحر"],
  balcony: ["Balcony or terrace", "Balcon ou terrasse", "شرفة أو تراس"],
  ac: ["Air conditioning", "Climatisation", "تكييف"],
  heating: ["Heating", "Chauffage", "تدفئة"],
  desk: ["Desk", "Bureau", "مكتب"],
  hairdryer: ["Hairdryer", "Sèche-cheveux", "مجفف شعر"],
};
const AT = { en: 0, fr: 1, ar: 2 };
export const facilityName = (key, lang) => FACILITIES[key]?.[AT[lang]] ?? "";
