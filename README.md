# Mirava Surfhouse — website
React + Vite, Tailwind, Three.js, GSAP/ScrollTrigger, Lenis, Lucide.

## Run
    npm install
    npm run dev       # local
    npm run build     # output in dist/ (deploy to any HTTPS static host)

## Fill in business details (src/config/site.js)
- whatsappNumber: digits only, e.g. 2126XXXXXXXX. Until set, WhatsApp shows "Coming soon".
- instagramUrl: official profile URL (shows "Coming soon" until set)
- contactEmail: the inbox that receives every form. Set it here, or as VITE_CONTACT_EMAIL in .env
  (copy .env.example).

## Forms: sent straight to your inbox
Forms are delivered by FormSubmit (https://formsubmit.co): free, no account, no key.
1. Set contactEmail.
2. Send one message from the site. FormSubmit e-mails you a confirmation link: click it, once.
3. From then on every message arrives in that inbox; "Reply" answers the visitor.
To keep the address out of the page's code, use the alias FormSubmit gives you as contactEmail.
Until contactEmail is set, the forms tell visitors that messages cannot be received yet.

## How the page works
- `src/sections/` one file per section, in page order in `src/App.jsx`.
- `src/gl/` the WebGL layer: `water.js` (footage, waterline, underwater), `board.js` and
  `boardShape.js` (the 3D board), `journey.js` (where the board is at each scroll position).
- `src/lib/motion.js` smooth scroll, scroll scenes, reveals. `src/lib/marine.js` live surf data.
- Layers: section backgrounds (z 0), WebGL canvas (z 1), content (z 2).
- Tall sections hold a `position: sticky` scene; nothing is pinned by script.
- Visitors with reduced motion, or without a usable GPU, get a static version of the same content.

## Content
- Text in 3 languages (EN/FR/AR, RTL): src/i18n/content.js
- Images: public/assets. Photos are labelled "Atmosphere image". Replace with official photos using the same file names.
- Logo: mark.webp and word.webp are cut out of logo.png with a transparent background. Not recoloured.

## Live surf report
Data from Open-Meteo, credited on the page. It works with no key and no account, but the free
service is for non-commercial use only. Before the site starts taking guests:
1. Subscribe to the API Standard plan at https://open-meteo.com/en/pricing (it includes the Marine API).
2. Put the key you receive in .env as VITE_WAVE_API_KEY, then rebuild. The code switches servers by itself.
The key is visible in the browser, as with any site without a server: watch usage in your Open-Meteo account.

## Not built yet
Booking, payments, prices, room capacities. `src/Booking.jsx` and `src/data.js` are an earlier demo and are not used.
