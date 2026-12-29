import { dateTime, useAdmin, useTr } from "./kit.jsx";

/** What the server refused, in words the team understands: [English, Français]. */
const ERRORS = {
  network: ["No connection.", "Pas de connexion."], password: ["Wrong sign-in name or password.", "Identifiant ou mot de passe incorrect."], too_many: ["Too many tries. Wait 15 minutes.", "Trop d’essais. Attendez 15 minutes."],
  forbidden: ["Your account does not allow this. Ask an administrator.", "Votre compte ne le permet pas. Demandez à un administrateur."], temporary_expired: ["This temporary password has expired. Ask the owner for a new one.", "Ce mot de passe provisoire a expiré. Demandez-en un autre au propriétaire."],
  current_password: ["The current password is not right.", "Le mot de passe actuel est incorrect."], password_length: ["Use at least 12 characters.", "Utilisez au moins 12 caractères."], password_same: ["Choose a different password.", "Choisissez un autre mot de passe."],
  password_weak: ["Too easy to guess. Use a few unrelated words.", "Trop facile à deviner. Utilisez quelques mots sans rapport."], login_used: ["This sign-in name is taken.", "Cet identifiant est déjà pris."], name_used: ["Someone already has this name. Add something to tell them apart.", "Ce nom existe déjà. Ajoutez un détail pour les distinguer."],
  last_owner: ["At least one owner must stay active.", "Il faut garder au moins un propriétaire actif."], origin: ["Open the back office from the site’s own address.", "Ouvrez le back-office depuis l’adresse du site."], unreadable: ["These details cannot be read with the key of this server.", "Ces informations sont illisibles avec la clé de ce serveur."],
  invalid: ["Check the highlighted field.", "Vérifiez le champ signalé."], in_use: ["This room has bookings or calendars. Untick “Open for booking” instead.", "Cette chambre a des réservations ou des calendriers. Décochez plutôt « Ouverte »."],
  season_overlap: ["These dates overlap another season.", "Ces dates chevauchent une autre saison."], unavailable: ["Not enough free places on these dates.", "Pas assez de places libres à ces dates."], dates: ["Check the dates.", "Vérifiez les dates."],
  over_total: ["This is more than what is owed. Write a reason to accept it.", "C’est plus que ce qui est dû. Écrivez une raison pour l’accepter."], over_paid: ["You cannot give back more than was received.", "Impossible de rendre plus que ce qui a été reçu."],
  not_confirmed: ["Confirm the request first.", "Confirmez d’abord la demande."], corrected: ["This line is already corrected.", "Cette ligne est déjà corrigée."], refund_first: ["Part of this money was given back. Correct the refund first.", "Une partie de cette somme a été rendue. Corrigez d’abord le remboursement."],
  paid_on: ["Check the date. It cannot be in the future.", "Vérifiez la date. Elle ne peut pas être dans le futur."], method: ["Choose a payment method from the list.", "Choisissez un mode de paiement dans la liste."], reason: ["Write a short reason.", "Écrivez une courte raison."],
  min_stay: ["The stay is too short.", "Le séjour est trop court."], too_long: ["The stay is too long.", "Le séjour est trop long."], guests: ["Check the number of guests.", "Vérifiez le nombre de personnes."], email: ["Check the e-mail address.", "Vérifiez l’adresse e-mail."],
  past: ["This date has passed.", "Cette date est passée."], too_early: ["Not before the arrival date. Change the dates first.", "Pas avant la date d’arrivée. Changez d’abord les dates."], extras: ["Check the activities and their days.", "Vérifiez les activités et leurs jours."],
  check_channel: ["Airbnb or Booking also shows a stay on these nights. Check there, then confirm.", "Airbnb ou Booking indique aussi un séjour à ces dates. Vérifiez chez eux, puis confirmez."],
  price_changed: ["The price or the booking has just changed. Check it again.", "Le prix ou la réservation vient de changer. Vérifiez à nouveau."], not_found: ["This no longer exists.", "Cela n’existe plus."],
  currency_locked: ["The currency cannot change any more: real bookings exist in the current one.", "La monnaie ne peut plus changer : de vraies réservations existent dans l’actuelle."],
  not_ready: ["Finish the list first.", "Terminez d’abord la liste."], amount: ["Check the amount.", "Vérifiez le montant."], image: ["This file could not be read as a photo.", "Ce fichier n’a pas pu être lu comme une photo."],
  places: ["One of these beds or rooms was just taken. Choose again.", "Un de ces lits ou chambres vient d’être pris. Choisissez à nouveau."], period: ["Choose a period of three years at most.", "Choisissez une période de trois ans au maximum."],
  guest_expected: ["This guest has a request, a stay to come or is in the house. Erase their details afterwards.", "Ce client a une demande, un séjour à venir ou est sur place. Effacez ses données après."], refund_open: ["A refund to this guest is still to be made.", "Un remboursement est encore dû à ce client."],
  name: ["Enter the guest’s name.", "Indiquez le nom du client."], room: ["Choose a room.", "Choisissez une chambre."], not_active: ["This booking has changed. Reload it.", "Cette réservation a changé. Rechargez-la."], server: ["The server had a problem.", "Le serveur a rencontré un problème."],
};

/** Why a calendar could not be read, as stored by the server. */
const CALENDAR = {
  bad_link: ["This link cannot be used. It must start with https:// and hold no password", "Lien inutilisable. Il doit commencer par https:// et ne contenir aucun mot de passe"], private_address: ["This link points inside a private network", "Ce lien mène vers un réseau privé"],
  calendar_repeats: ["This calendar holds repeating events, which the site cannot read. Enter them there one by one", "Ce calendrier contient des événements répétés, que le site ne sait pas lire. Saisissez-les là-bas un par un"],
  too_large: ["This calendar is too large", "Ce calendrier est trop volumineux"], timeout: ["The platform did not answer in time", "La plateforme n’a pas répondu à temps"], unreachable: ["The platform could not be reached", "La plateforme est injoignable"],
  redirects: ["This link redirects too many times", "Ce lien redirige trop de fois"], not_calendar: ["This link does not lead to a calendar", "Ce lien ne mène pas à un calendrier"], http_404: ["This link no longer exists. Copy it again from the platform", "Ce lien n’existe plus. Copiez-le à nouveau depuis la plateforme"],
};
export const calendarProblem = (code, tr) => tr(...(CALENDAR[code] || ["The calendar could not be read", "Le calendrier n’a pas pu être lu"]));

const FALLBACK = ["That did not work.", "Cela n’a pas fonctionné."];
export const explain = (error, tr) => tr(...(ERRORS[error?.code] || FALLBACK));

/** A calendar that has not been read for an hour or more, and what to do about it. */
export function LateCalendar({ feed: f }) {
  const tr = useTr();
  const { lang } = useAdmin();
  const since = f.last_sync ? tr(`not read since ${dateTime(f.last_sync, lang)}.`, `plus lu depuis le ${dateTime(f.last_sync, lang)}.`) : tr("never read so far.", "jamais lu jusqu’ici.");
  return <>{since} {f.last_error && `${calendarProblem(f.last_error, tr)}.`} {tr(`Its last known dates stay closed. Newer bookings on ${f.channel} are missing here: check there before you confirm.`, `Ses dernières dates connues restent fermées. Les réservations ${f.channel} plus récentes manquent ici : vérifiez là-bas avant de confirmer.`)}</>;
}
