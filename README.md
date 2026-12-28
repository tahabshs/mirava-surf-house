# Mirava Surfhouse: website, booking and back office
React + Vite, Tailwind, Three.js, GSAP/ScrollTrigger, Lenis. Server: Node, Express and SQLite (one file, no database to install).

## Run
Needs Node 22.13 or newer.

    npm install
    npm run dev                      # site, booking and back office, for development
    npm run build && npm start       # production, http://localhost:8787
    npm test                         # booking rules, payment, calendars, access

The back office is at `/admin`. Set `ADMIN_PASSWORD` in `.env`; otherwise a new password is printed in the terminal at each start.
The guide for the team is [docs/guide-equipe.md](docs/guide-equipe.md) (French).

## Settings that live in `.env`
Copy `.env.example` to `.env`; each line is explained there. Never commit `.env`.

| What | Without it |
|---|---|
| `ADMIN_PASSWORD` | a new password at each start |
| `SITE_URL` | required to go live |
| `SMTP_*` | nothing is e-mailed; messages and bookings still reach the back office. Required to go live |
| `CMI_*` | in live mode guests send a request, held 48 h, that the house confirms |
| `WAVE_API_KEY` | the free Open-Meteo service, which is for non-commercial use only |

Everything else (rooms, prices, texts, photos, hours, rules, company details) is changed in the back office.

## Test mode and live mode
The site starts in test mode with example rooms and prices, and a payment page where no money moves.
The back office lists what is missing and refuses to go live until the required items are done.
Test bookings never take places from real ones.

## Hosting
One Node process serves everything, so a static host is not enough (the site would show, but booking would be closed).
Choose a host that runs Node with a **persistent disk**, and HTTPS in front. Behind a proxy set `TRUST_PROXY=1`.
Run a single instance. All data is in `DATA_DIR` (default `data/`): database, uploaded photos, daily backups.
Daily backups stay on the same disk and cover the database only, so also copy the whole `data/` folder elsewhere regularly.

## Card payment (CMI)
Set the client ID, the store key and `SITE_URL`. The CMI test gateway is used until `CMI_GATEWAY` is set to the live address.
Give CMI the callback address `<SITE_URL>/api/pay/cmi/callback`. The signature is covered by automated tests, but the exchange
has not been tried with real CMI credentials: make a test payment with theirs before opening.

## Waves (Open-Meteo)
1. Subscribe at https://open-meteo.com/en/pricing (the plan must include the Marine API).
2. Put the key in `.env` as `WAVE_API_KEY` and restart. It stays on the server.

## Airbnb, Booking.com, Hostelworld
Back office, "Airbnb, Booking": calendars are exchanged by iCal links. Ours are read every 15 minutes; the platforms refresh on
their own schedule, so a small risk of double booking remains. Hostelworld needs a channel manager.

## Where things are
- `src/sections/`, `src/gl/`: the home page and its 3D. `src/pages/`: the other pages. `src/booking/`: booking and the guest's own page. `src/admin/`: back office.
- `src/i18n/`: original texts in three languages. Changes made in the back office are stored in the database and win over these.
- `server/`: API, prices and availability (`bookings.js`), payment, mail, calendars, back office. `shared/`: rules used by both sides.
- Reduced motion, or no usable GPU: visitors get a static version with the same content.
- Not used any more: `src/Booking.jsx`, `src/data.js`, `src/components/{Hero,Sections,Gallery,Contact}.jsx`.
