// Every public address, with the title and description search engines see, in three languages.
// Used by the server (first response) and by the page (when moving around).
import { LANGS } from "./langs.js";
import { putWords, wordsOf } from "./property.js";

const P = (en, fr, ar) => ({ en, fr, ar });
export const PAGES = {
  "": P(
    ["{houseFull}: surf house in {place}, {area}", "Surf house in {place}, {area}. Shared and private rooms, surf lessons, yoga and rooftop evenings, {beachTrip} from the beach."],
    ["{houseFull} : surf house à {place}, {area}", "Surf house à {place}, {area}. Chambres partagées et privées, cours de surf, yoga et soirées rooftop, à {beachTrip} de la plage."],
    ["{houseFull}: بيت لركوب الأمواج في {place}، {area}", "بيت لركوب الأمواج في {place} قرب {area}. غرف مشتركة وخاصة ودروس ويوغا وأمسيات على السطح، على بعد {beachTrip} من الشاطئ."]),
  rooms: P(
    ["Rooms: shared beds and private rooms", "Sleep on the hill above the beach in {place}. Shared beds and private rooms with prices and live availability."],
    ["Chambres : lits partagés et chambres privées", "Dormez sur la colline face à la plage de {place}. Lits partagés et chambres privées, prix et disponibilités en direct."],
    ["الغرف: أسرّة مشتركة وغرف خاصة", "نم على التلّة المطلة على شاطئ {place}. أسرّة مشتركة وغرف خاصة مع الأسعار والتوفر."]),
  surf: P(
    ["Surf lessons and board rental in {place}", "Surf lessons for every level, beach sessions and board rental in {place}, with a live wave report."],
    ["Cours de surf et location de planches à {place}", "Cours de surf tous niveaux, sessions plage et location de planches à {place}, avec les vagues en direct."],
    ["دروس ركوب الأمواج وكراء الألواح في {place}", "دروس لكل المستويات وجلسات على الشاطئ وكراء الألواح في {place}، مع حالة الموج مباشرة."]),
  experiences: P(
    ["Yoga, horse riding, fishing and cinema", "Yoga, horse riding along the coast, sea-to-plate fishing and film nights at {house} in {place}."],
    ["Yoga, équitation, pêche et cinéma", "Yoga, équitation le long de la côte, pêche de la mer à l’assiette et soirées ciné à {house}, {place}."],
    ["يوغا وركوب الخيل وصيد وسينما", "يوغا وركوب الخيل على الساحل وصيد من البحر إلى المائدة وأمسيات سينما في {house}، {place}."]),
  food: P(
    ["Restaurant and rooftop buffet", "A ground-floor restaurant and a rooftop buffet facing the ocean in {place}."],
    ["Restaurant et buffet rooftop", "Un restaurant au rez-de-chaussée et un buffet sur le rooftop face à l’océan, à {place}."],
    ["المطعم وبوفيه السطح", "مطعم في الطابق الأرضي وبوفيه على السطح قبالة المحيط في {place}."]),
  beauty: P(
    ["Head spa, hair, nails and lashes", "Head spa, hair, nails and lashes on the ground floor of {house}, for after the sea."],
    ["Head spa, coiffure, ongles et cils", "Head spa, coiffure, ongles et cils au rez-de-chaussée de {house}, pour l’après-mer."],
    ["سبا الرأس والشعر والأظافر والرموش", "سبا الرأس والشعر والأظافر والرموش في الطابق الأرضي من {house}، بعد البحر."]),
  rooftop: P(
    ["Rooftop evenings: weekend programme", "Musicians and themed evenings on the {house} rooftop, on Saturday or Sunday."],
    ["Soirées rooftop : le programme du week-end", "Musiciens et soirées à thème sur le rooftop de {house}, le samedi ou le dimanche."],
    ["أمسيات السطح: برنامج نهاية الأسبوع", "موسيقيون وأمسيات بأجواء متنوعة على سطح {house}، يوم السبت أو الأحد."]),
  farm: P(
    ["The farm, our next project", "Vegetables, eggs, butter and meat from our own farm: the next chapter for the {house} kitchen."],
    ["La ferme, notre prochain projet", "Légumes, œufs, beurre et viande de notre ferme : la suite de l’histoire pour la cuisine de {house}."],
    ["الضيعة، مشروعنا القادم", "خضر وبيض وزبدة ولحوم من ضيعتنا: الفصل القادم لمطبخ {house}."]),
  groups: P(
    ["Groups and honeymoons: ask for a quote", "Bring your crew or celebrate for two. Tell us your plans and we prepare a quote for your stay in {place}."],
    ["Groupes et lune de miel : demander un devis", "Venez en bande ou en amoureux. Parlez-nous de votre projet, nous préparons un devis pour votre séjour à {place}."],
    ["المجموعات وشهر العسل: اطلب عرض سعر", "تعال مع أصدقائك أو احتفل مع شريكك. أخبرنا بخطتك ونعدّ لك عرضًا لإقامتك في {place}."]),
  info: P(
    ["Practical info: getting here, FAQ, contact", "How to reach {house} in {place}, answers to common questions, and how to contact the house."],
    ["Infos pratiques : accès, FAQ, contact", "Comment rejoindre {house} à {place}, réponses aux questions fréquentes et contact."],
    ["معلومات عملية: الوصول والأسئلة والتواصل", "كيف تصل إلى {house} في {place}، وأجوبة عن الأسئلة الشائعة، وطرق التواصل."]),
  book: P(
    ["Book your stay", "Choose your dates with the swell forecast, pick a bed or a room, add surf and yoga, and book direct with {house}."],
    ["Réserver votre séjour", "Choisissez vos dates avec la prévision de houle, un lit ou une chambre, ajoutez surf et yoga, et réservez en direct."],
    ["احجز إقامتك", "اختر تواريخك مع توقعات الموج، وسريرًا أو غرفة، وأضف الأمواج واليوغا، واحجز مباشرة مع {house}."]),
  booking: P(["Your booking", ""], ["Votre réservation", ""], ["حجزك", ""]),
  terms: P(["Terms of sale", "Terms of sale of {houseFull}."], ["Conditions de vente", "Conditions générales de vente de {houseFull}."], ["شروط البيع", "شروط البيع في {house}."]),
  cancellation: P(["Cancellation and refunds", "Cancellation and refund rules of {houseFull}."], ["Annulation et remboursement", "Règles d’annulation et de remboursement de {houseFull}."], ["الإلغاء والاسترجاع", "قواعد الإلغاء والاسترجاع في {house}."]),
  privacy: P(["Privacy", "How {houseFull} handles personal data, under Moroccan law 09-08."], ["Confidentialité", "Comment {houseFull} traite vos données personnelles, selon la loi 09-08."], ["الخصوصية", "كيف تتعامل {house} مع المعطيات الشخصية وفق القانون 09-08."]),
  legal: P(["Legal notice", "Legal notice of {houseFull}."], ["Mentions légales", "Mentions légales de {houseFull}."], ["البيانات القانونية", "البيانات القانونية ل{house}."]),
};
export const HIDDEN = ["booking"]; // private to one guest, never listed

/** Title and description of one page, with the changes made in the back office ("seo.rooms.0"). */
export function pageMeta(page, lang, { property, texts = {} }) {
  const words = wordsOf(property, lang);
  const [title, description] = PAGES[page][lang].map((text, i) => putWords(texts[lang]?.[`seo.${page || "home"}.${i}`] || text, words));
  return { title: page ? `${title} | ${words.houseFull}` : title, description };
}

/** "/fr/rooms" -> { lang: "fr", page: "rooms" }. page is null when nothing lives there. */
export function parsePath(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  const lang = LANGS.includes(parts[0]) ? parts.shift() : null;
  const page = parts.join("/");
  return { lang, page: Object.hasOwn(PAGES, page) || page === "admin" ? page : null };
}
export const pathTo = (lang, page = "") => `/${lang}${page ? "/" + page : ""}`;
