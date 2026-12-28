import { site } from "../lib/site.js";

// Contact details come from the back office (Settings). These values are only used without the server.
export const SITE = {
  whatsappNumber: site.contact.whatsapp || "",
  instagramUrl: site.contact.instagram || "",
  contactEmail: site.contact.email || import.meta.env.VITE_CONTACT_EMAIL || "",
  phone: site.contact.phone || "",
  mapsQuery: "Tisaliouine, Tamraght, Aourir, Agadir, Morocco",
  coast: { lat: 30.51, lon: -9.7 }, // point just offshore, used for the live surf report
};
export const hasWhatsApp = Boolean(SITE.whatsappNumber)
export const waLink = (msg) => `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(msg)}`
export const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SITE.mapsQuery)}`
export const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(SITE.mapsQuery)}&output=embed`
