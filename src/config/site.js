import { site } from "../lib/site.js";

// Contact details come from the back office (Settings).
export const SITE = {
  whatsappNumber: site.contact.whatsapp || "",
  instagramUrl: site.contact.instagram || "",
  facebookUrl: site.contact.facebook || "",
  tiktokUrl: site.contact.tiktok || "",
  contactEmail: site.contact.email || "",
  phone: site.contact.phone || "",
};
export const hasWhatsApp = Boolean(SITE.whatsappNumber);
export const waLink = (msg) => `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(msg)}`;

const { latitude, longitude, address } = site.property;
const spot = encodeURIComponent(latitude !== null && longitude !== null ? `${latitude},${longitude}` : address.en);
export const mapsLink = `https://www.google.com/maps/search/?api=1&query=${spot}`;
export const mapsEmbed = `https://www.google.com/maps?q=${spot}&output=embed`;
