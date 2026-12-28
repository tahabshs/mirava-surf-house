// Replace placeholders here. Nothing else needs editing.
export const SITE = {
  whatsappNumber: '',      // international format, digits only, e.g. 2126XXXXXXXX
  instagramUrl: '',        // e.g. https://instagram.com/<official_handle>
  contactEmail: '',        // used by the contact form when EmailJS is not set up
  mapsQuery: 'Tisaliouine, Tamraght, Aourir, Agadir, Morocco',
  coast: { lat: 30.51, lon: -9.7 }, // point just offshore, used for the live surf report
  legalUrl: '', privacyUrl: '',
  emailjs: {
    serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID,
    templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
    publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY,
  },
}
export const hasWhatsApp = Boolean(SITE.whatsappNumber)
export const hasEmailJs = Object.values(SITE.emailjs).every(Boolean)
export const waLink = (msg) => `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(msg)}`
export const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SITE.mapsQuery)}`
export const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(SITE.mapsQuery)}&output=embed`
