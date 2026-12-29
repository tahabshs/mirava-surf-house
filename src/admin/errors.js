/** What the server refused, in words the team understands: [English, Français]. */
const ERRORS = {
  network: ["No connection.", "Pas de connexion."], password: ["Wrong password.", "Mot de passe incorrect."], too_many: ["Too many tries. Wait 15 minutes.", "Trop d’essais. Attendez 15 minutes."],
  invalid: ["Check the highlighted field.", "Vérifiez le champ signalé."], in_use: ["This room has bookings or calendars. Untick “Open for booking” instead.", "Cette chambre a des réservations ou des calendriers. Décochez plutôt « Ouverte »."],
  season_overlap: ["These dates overlap another season.", "Ces dates chevauchent une autre saison."], unavailable: ["Not enough free places on these dates.", "Pas assez de places libres à ces dates."], dates: ["Check the dates.", "Vérifiez les dates."],
  over_total: ["This is more than what is owed. Write a reason to accept it.", "C’est plus que ce qui est dû. Écrivez une raison pour l’accepter."], over_paid: ["You cannot give back more than was received.", "Impossible de rendre plus que ce qui a été reçu."],
  not_confirmed: ["Confirm the request first.", "Confirmez d’abord la demande."], corrected: ["This line is already corrected.", "Cette ligne est déjà corrigée."], refund_first: ["Part of this money was given back. Correct the refund first.", "Une partie de cette somme a été rendue. Corrigez d’abord le remboursement."],
  paid_on: ["Check the date. It cannot be in the future.", "Vérifiez la date. Elle ne peut pas être dans le futur."], method: ["Choose a payment method from the list.", "Choisissez un mode de paiement dans la liste."], reason: ["Write a short reason.", "Écrivez une courte raison."],
  min_stay: ["The stay is too short.", "Le séjour est trop court."], too_long: ["The stay is too long.", "Le séjour est trop long."], guests: ["Check the number of guests.", "Vérifiez le nombre de personnes."], email: ["Check the e-mail address.", "Vérifiez l’adresse e-mail."],
  past: ["This date has passed.", "Cette date est passée."], too_early: ["Not before the arrival date. Change the dates first.", "Pas avant la date d’arrivée. Changez d’abord les dates."], extras: ["Check the activities and their days.", "Vérifiez les activités et leurs jours."],
  check_channel: ["Airbnb or Booking also shows a stay on these nights. Check there, then confirm.", "Airbnb ou Booking indique aussi un séjour à ces dates. Vérifiez chez eux, puis confirmez."],
  price_changed: ["The price or the booking has just changed. Check it again.", "Le prix ou la réservation vient de changer. Vérifiez à nouveau."], not_found: ["This no longer exists.", "Cela n’existe plus."],
  not_ready: ["Finish the list first.", "Terminez d’abord la liste."], amount: ["Check the amount.", "Vérifiez le montant."], image: ["This file could not be read as a photo.", "Ce fichier n’a pas pu être lu comme une photo."],
  name: ["Enter the guest’s name.", "Indiquez le nom du client."], room: ["Choose a room.", "Choisissez une chambre."], not_active: ["This booking has changed. Reload it.", "Cette réservation a changé. Rechargez-la."], server: ["The server had a problem.", "Le serveur a rencontré un problème."],
};

const FALLBACK = ["That did not work.", "Cela n’a pas fonctionné."];
export const explain = (error, tr) => tr(...(ERRORS[error?.code] || FALLBACK));
