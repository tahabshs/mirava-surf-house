// Every public address, with the title and description search engines see, in three languages.
// Used by the server (first response) and by the page (when moving around).
export const LANGS = ["en", "fr", "ar"];
const P = (en, fr, ar) => ({ en, fr, ar });
export const PAGES = {
  "": P(
    ["MIRAVA Surfhouse: surf house in Tamraght, Agadir", "Surf house in Tamraght, Agadir. Shared and private rooms, surf lessons, yoga and rooftop evenings, two minutes from the beach."],
    ["MIRAVA Surfhouse : surf house à Tamraght, Agadir", "Surf house à Tamraght, Agadir. Chambres partagées et privées, cours de surf, yoga et soirées rooftop, à deux minutes de la plage."],
    ["ميرافا: بيت لركوب الأمواج في تمراغت، أكادير", "بيت لركوب الأمواج في تمراغت قرب أكادير. غرف مشتركة وخاصة ودروس ويوغا وأمسيات على السطح، على بعد دقيقتين من الشاطئ."]),
  rooms: P(
    ["Rooms: shared beds and private rooms", "Sleep on the hill above the beach in Tamraght. Shared beds and private rooms with prices and live availability."],
    ["Chambres : lits partagés et chambres privées", "Dormez sur la colline face à la plage de Tamraght. Lits partagés et chambres privées, prix et disponibilités en direct."],
    ["الغرف: أسرّة مشتركة وغرف خاصة", "نم على التلّة المطلة على شاطئ تمراغت. أسرّة مشتركة وغرف خاصة مع الأسعار والتوفر."]),
  surf: P(
    ["Surf lessons and board rental in Tamraght", "Surf lessons for every level, beach sessions and board rental in Tamraght, with a live wave report."],
    ["Cours de surf et location de planches à Tamraght", "Cours de surf tous niveaux, sessions plage et location de planches à Tamraght, avec les vagues en direct."],
    ["دروس ركوب الأمواج وكراء الألواح في تمراغت", "دروس لكل المستويات وجلسات على الشاطئ وكراء الألواح في تمراغت، مع حالة الموج مباشرة."]),
  experiences: P(
    ["Yoga, horse riding, fishing and cinema", "Yoga, horse riding along the coast, sea-to-plate fishing and film nights at Mirava in Tamraght."],
    ["Yoga, équitation, pêche et cinéma", "Yoga, équitation le long de la côte, pêche de la mer à l’assiette et soirées ciné à Mirava, Tamraght."],
    ["يوغا وركوب الخيل وصيد وسينما", "يوغا وركوب الخيل على الساحل وصيد من البحر إلى المائدة وأمسيات سينما في ميرافا، تمراغت."]),
  food: P(
    ["Restaurant and rooftop buffet", "A ground-floor restaurant and a rooftop buffet facing the ocean in Tamraght."],
    ["Restaurant et buffet rooftop", "Un restaurant au rez-de-chaussée et un buffet sur le rooftop face à l’océan, à Tamraght."],
    ["المطعم وبوفيه السطح", "مطعم في الطابق الأرضي وبوفيه على السطح قبالة المحيط في تمراغت."]),
  beauty: P(
    ["Head spa, hair, nails and lashes", "Head spa, hair, nails and lashes on the ground floor of Mirava, for after the sea."],
    ["Head spa, coiffure, ongles et cils", "Head spa, coiffure, ongles et cils au rez-de-chaussée de Mirava, pour l’après-mer."],
    ["سبا الرأس والشعر والأظافر والرموش", "سبا الرأس والشعر والأظافر والرموش في الطابق الأرضي من ميرافا، بعد البحر."]),
  rooftop: P(
    ["Rooftop evenings: weekend programme", "Musicians and themed evenings on the Mirava rooftop, on Saturday or Sunday."],
    ["Soirées rooftop : le programme du week-end", "Musiciens et soirées à thème sur le rooftop de Mirava, le samedi ou le dimanche."],
    ["أمسيات السطح: برنامج نهاية الأسبوع", "موسيقيون وأمسيات بأجواء متنوعة على سطح ميرافا، يوم السبت أو الأحد."]),
  farm: P(
    ["The farm, our next project", "Vegetables, eggs, butter and meat from our own farm: the next chapter for the Mirava kitchen."],
    ["La ferme, notre prochain projet", "Légumes, œufs, beurre et viande de notre ferme : la suite de l’histoire pour la cuisine de Mirava."],
    ["الضيعة، مشروعنا القادم", "خضر وبيض وزبدة ولحوم من ضيعتنا: الفصل القادم لمطبخ ميرافا."]),
  groups: P(
    ["Groups and honeymoons: ask for a quote", "Bring your crew or celebrate for two. Tell us your plans and we prepare a quote for your stay in Tamraght."],
    ["Groupes et lune de miel : demander un devis", "Venez en bande ou en amoureux. Parlez-nous de votre projet, nous préparons un devis pour votre séjour à Tamraght."],
    ["المجموعات وشهر العسل: اطلب عرض سعر", "تعال مع أصدقائك أو احتفل مع شريكك. أخبرنا بخطتك ونعدّ لك عرضًا لإقامتك في تمراغت."]),
  info: P(
    ["Practical info: getting here, FAQ, contact", "How to reach Mirava in Tamraght, answers to common questions, and how to contact the house."],
    ["Infos pratiques : accès, FAQ, contact", "Comment rejoindre Mirava à Tamraght, réponses aux questions fréquentes et contact."],
    ["معلومات عملية: الوصول والأسئلة والتواصل", "كيف تصل إلى ميرافا في تمراغت، وأجوبة عن الأسئلة الشائعة، وطرق التواصل."]),
  book: P(
    ["Book your stay", "Choose your dates with the swell forecast, pick a bed or a room, add surf and yoga, and book direct with Mirava."],
    ["Réserver votre séjour", "Choisissez vos dates avec la prévision de houle, un lit ou une chambre, ajoutez surf et yoga, et réservez en direct."],
    ["احجز إقامتك", "اختر تواريخك مع توقعات الموج، وسريرًا أو غرفة، وأضف الأمواج واليوغا، واحجز مباشرة مع ميرافا."]),
  booking: P(["Your booking", ""], ["Votre réservation", ""], ["حجزك", ""]),
  terms: P(["Terms of sale", "Terms of sale of Mirava Surfhouse."], ["Conditions de vente", "Conditions générales de vente de Mirava Surfhouse."], ["شروط البيع", "شروط البيع في ميرافا."]),
  cancellation: P(["Cancellation and refunds", "Cancellation and refund rules of Mirava Surfhouse."], ["Annulation et remboursement", "Règles d’annulation et de remboursement de Mirava Surfhouse."], ["الإلغاء والاسترجاع", "قواعد الإلغاء والاسترجاع في ميرافا."]),
  privacy: P(["Privacy", "How Mirava Surfhouse handles personal data, under Moroccan law 09-08."], ["Confidentialité", "Comment Mirava Surfhouse traite vos données personnelles, selon la loi 09-08."], ["الخصوصية", "كيف تتعامل ميرافا مع المعطيات الشخصية وفق القانون 09-08."]),
  legal: P(["Legal notice", "Legal notice of Mirava Surfhouse."], ["Mentions légales", "Mentions légales de Mirava Surfhouse."], ["البيانات القانونية", "البيانات القانونية لميرافا."]),
};
export const HIDDEN = ["booking"]; // private to one guest, never listed
export const pageTitle = (page, lang) => (page ? `${PAGES[page][lang][0]} | MIRAVA Surfhouse` : PAGES[""][lang][0]);

/** "/fr/rooms" -> { lang: "fr", page: "rooms" }. page is null when nothing lives there. */
export function parsePath(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  const lang = LANGS.includes(parts[0]) ? parts.shift() : null;
  const page = parts.join("/");
  return { lang, page: Object.hasOwn(PAGES, page) || page === "admin" ? page : null };
}
export const pathTo = (lang, page = "") => `/${lang}${page ? "/" + page : ""}`;
