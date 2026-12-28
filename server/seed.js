// Example rooms and activities, so the booking can be tried before the real ones exist.
// Each carries example = 1 until it is saved in the back office; the site cannot go live before that.
const L = (en, fr, ar) => ({ en, fr, ar });

const ROOMS = [
  { kind: "shared", units: 6, capacity: 1, price: 180, bath: "shared", name: L("Shared room", "Chambre partagée", "غرفة مشتركة"),
    text: L("One bed among fellow surfers. Tadelakt walls, wood and a reed ceiling.", "Un lit parmi d’autres surfeurs. Murs en tadelakt, bois et plafond en roseau.", "سرير وسط راكبي أمواج آخرين. جدران من التادلاكت وخشب وسقف من القصب.") },
  { kind: "private", units: 2, capacity: 2, price: 550, bath: "private", name: L("Private room", "Chambre privée", "غرفة خاصة"),
    text: L("A quiet room of your own for one or two, with warm light and a door that closes.", "Une chambre calme rien qu’à vous, pour une ou deux personnes, à la lumière chaude.", "غرفة هادئة لك وحدك، لشخص أو شخصين، بإضاءة دافئة.") },
];
const ACTIVITIES = [
  ["surf", 300, "person", "morning", L("Surf lesson", "Cours de surf", "درس ركوب الأمواج"), L("A guided session for your level, board included.", "Une session guidée selon votre niveau, planche comprise.", "حصة موجهة حسب مستواك، مع اللوح.")],
  ["surf", 200, "person", "afternoon", L("Beach session", "Session plage", "جلسة على الشاطئ"), L("Out with the group, for surfers who already stand up.", "Avec le groupe, pour celles et ceux qui tiennent déjà debout.", "مع المجموعة، لمن يقف على اللوح من قبل.")],
  ["surf", 120, "item", "morning", L("Board rental", "Location de planche", "كراء لوح"), L("One board for the day.", "Une planche pour la journée.", "لوح ليوم كامل.")],
  ["experiences", 100, "person", "morning", L("Yoga", "Yoga", "يوغا"), L("Stretch out before or after the water.", "S’étirer avant ou après l’eau.", "تمدّد قبل البحر أو بعده.")],
  ["experiences", 350, "person", "afternoon", L("Horse riding", "Équitation", "ركوب الخيل"), L("Along the coast, with a local partner.", "Le long de la côte, avec un partenaire local.", "على طول الساحل مع شريك محلي.")],
  ["experiences", 400, "person", "morning", L("Sea-to-plate fishing", "Pêche de la mer à l’assiette", "صيد من البحر إلى المائدة"), L("Fish with locals, then eat your catch.", "Pêchez avec des locaux, puis dégustez vos prises.", "اصطد مع أهل المكان ثم تذوّق صيدك.")],
  ["food", 120, "person", "evening", L("Dinner", "Dîner", "عشاء"), L("The evening meal at the house.", "Le repas du soir à la maison.", "وجبة المساء في البيت.")],
  ["beauty", 250, "item", "afternoon", L("Head spa", "Head spa", "سبا الرأس"), L("Salt out, shoulders down.", "Le sel s’en va, les épaules se relâchent.", "وداعًا للملح والتعب.")],
  ["beauty", 150, "item", "afternoon", L("Hair", "Coiffure", "الشعر"), L("Care and styling after the sea.", "Soin et coiffage après la mer.", "عناية وتصفيف بعد البحر.")],
  ["beauty", 120, "item", "afternoon", L("Nails", "Ongles", "الأظافر"), L("Hands and feet.", "Mains et pieds.", "اليدان والقدمان.")],
  ["beauty", 200, "item", "afternoon", L("Lashes", "Cils", "الرموش"), L("Lash treatment on the ground floor.", "Soin des cils au rez-de-chaussée.", "عناية بالرموش في الطابق الأرضي.")],
];

export function seed(insert) {
  ROOMS.forEach((r, i) => insert("rooms", { ...r, photos: [], sort: i, example: 1 }));
  ACTIVITIES.forEach(([category, price, unit, moment, name, text], i) => insert("activities", { category, price, unit, moment, name, text, sort: i, example: 1 }));
}
