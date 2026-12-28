// Business details. Fill these in; nothing else needs editing.
export const SITE = {
  whatsappNumber: '',      // international format, digits only, e.g. 2126XXXXXXXX
  instagramUrl: '',        // e.g. https://instagram.com/<official_handle>
  // Inbox that receives every form (contact, booking, quotes). A FormSubmit alias also works,
  // and keeps the address out of the page's code.
  contactEmail: import.meta.env.VITE_CONTACT_EMAIL || '',
  mapsQuery: 'Tisaliouine, Tamraght, Aourir, Agadir, Morocco',
  coast: { lat: 30.51, lon: -9.7 }, // point just offshore, used for the live surf report
  waveApiKey: import.meta.env.VITE_WAVE_API_KEY || '', // Open-Meteo key, needed once the site is commercial
}
export const hasWhatsApp = Boolean(SITE.whatsappNumber)
export const waLink = (msg) => `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(msg)}`
export const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SITE.mapsQuery)}`
export const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(SITE.mapsQuery)}&output=embed`
