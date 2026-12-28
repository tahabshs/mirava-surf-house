# Mirava Surfhouse — website
React + Vite, Tailwind, Three.js, GSAP/ScrollTrigger, Lenis, Lucide, EmailJS.

## Run
    npm install
    npm run dev       # local
    npm run build     # output in dist/ (deploy to any HTTPS static host)

## Fill in business details (src/config/site.js)
- whatsappNumber: digits only, e.g. 2126XXXXXXXX. Until set, WhatsApp shows "Coming soon".
- instagramUrl: official profile URL (shows "Coming soon" until set)
- contactEmail: fallback for the contact form
- legalUrl / privacyUrl: footer links appear once set
- EmailJS (optional): copy .env.example to .env and add service ID, template ID, public key.
  Template variables: from_name, reply_to, subject, message.

The contact form uses the first channel that is configured: EmailJS, then WhatsApp, then email.
With none of them it tells the visitor that messages cannot be received yet.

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
Data from Open-Meteo (credited on the page). Their free API is for non-commercial use:
get a commercial plan before launch, or change the URLs in src/lib/marine.js.

## Not built yet
Booking, payments, prices, room capacities. `src/Booking.jsx` and `src/data.js` are an earlier demo and are not used.
