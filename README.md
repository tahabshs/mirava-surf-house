# Mirava Surfhouse: website, booking and back office
React + Vite, Tailwind, Three.js, GSAP/ScrollTrigger, Lenis. Server: Node, Express and SQLite (one file, no database to install).

## Run
Needs Node 22.13 or newer.

    npm install
    npm run dev                      # site, booking and back office, for development
    npm run build && npm start       # production, http://localhost:8787
    npm test                         # rules, prices, payments, database updates, calendars, access, backups
    npm run test:browser             # complete journeys in a real browser: guest, team, a second house, accessibility, attacks

The browser tests use Chrome or Edge. For the engine of iPhones, or Firefox: `npx playwright-core install webkit firefox`, then set
`BROWSER_ENGINE` to `webkit` or `firefox`.

The back office is at `/admin`. Create the first account on the computer that runs the site:

    npm run owner amina "Amina Alaoui"

It prints a temporary password, to be replaced at the first sign-in. The same command gives an owner who forgot their password a new one.
Other people are added in the back office, under Team.

## Guides
| For | Guide |
|---|---|
| Installing and updating the server | [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) |
| Saving and bringing back the data | [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) |
| Setting up another house | [CLIENT_SETUP_GUIDE.md](CLIENT_SETUP_GUIDE.md) |
| The owner and the team | [ADMIN_USER_GUIDE.md](ADMIN_USER_GUIDE.md), in French [docs/guide-equipe.md](docs/guide-equipe.md) |
| Protection of the data, open legal points | [SECURITY_AND_COMPLIANCE.md](SECURITY_AND_COMPLIANCE.md) |
| What is proven, what is not, what stands before the opening | [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) |

## Settings that live in `.env`
Copy `.env.example` to `.env`. Every variable is explained in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md). Never commit `.env`.

| What | Without it |
|---|---|
| `DATA_KEY` | a key is made in `DATA_DIR/data.key`. It encrypts identity details: keep a copy away from the backups |
| `SITE_URL` | required to go live |
| `SMTP_*` | nothing is e-mailed; messages and bookings still reach the back office. Required to go live |
| `WAVE_API_KEY` | test mode uses the free Open-Meteo service (non-commercial use only); once the site is live, the forecast is hidden |

Everything else (the house itself, rooms, prices, texts, photos, hours, rules, company details) is changed in the back office.

## Which house this is
No page, e-mail or export names the house by itself: they all read Settings. The starting values are in `shared/property.js`, and
`server/property.test.js` runs an invented house to prove that nothing of the first one is left.

| Setting | Used for |
|---|---|
| Names, village, city, address, airport, ways to come | every text, as `{house}`, `{houseFull}`, `{place}`, `{area}`, `{addressLine}`, `{airport}`, `{byCar}`, `{beachTrip}` |
| Logos | menu, footer, 3D board, browser tab. Without them the short name is written |
| Currency | every price, e-mail and export. Numbers are not converted, and it cannot change once real bookings exist |
| Languages | the first one is the main one. Addresses in a language that is not offered lead to the main one |
| Time zone | what "today" means: arrivals, reminders, calendars |
| Position of the house, point at sea | the map, search engines, the wave forecast |
| Letters | booking numbers, for example `MIR-7KD42P` |

Texts that describe the first house (its floors, its farm, how far the airport is) are ordinary texts: rewrite them under Texts.
Page titles and descriptions for search engines are there too. The map comes from Google, only after the visitor asks for it.

## Accounts and access
| Role | May do |
|---|---|
| Owner | everything |
| Administrator | everything except accounts, backups and opening the site |
| Team | reservations, calendar, arrivals and departures, housekeeping, guests, messages, writing down a payment. Identity details only from the day of arrival to the departure |

The table is `server/roles.js`. Every back-office route names the permission it needs, and a test walks all of them for each role.
Passwords are hashed with scrypt. Sessions last 12 hours, or 4 without use, and end when a person signs out or their account changes.
What is done outside bookings is recorded for one year (Team, Activity); each booking has its own history.

## Test mode and live mode
The site starts in test mode with example rooms and prices.
The back office lists what is missing and refuses to go live until the required items are done.
Test bookings never take places from real ones.

## Hosting
One Node process serves everything, so a static host is not enough (the site would show, but booking would be closed).
Choose a host that runs Node with a **persistent disk**, and HTTPS in front. All data is in `DATA_DIR` (default `data/`).

- **One copy only.** A second one on the same data folder refuses to start (`server/lock.js`).
- **Health:** `/api/health` reads the database and answers `{"ok":true}`.
- **Stopping** (`SIGTERM`, Ctrl+C) lets the visits, the e-mail and the backup under way finish.
- **Errors** are written without e-mail addresses or booking keys (`server/log.js`).
- **Backups:** every day, database and photos in one file, opened again to check it, with a second copy in `BACKUP_COPY_DIR`. `npm run backup` makes one now, `npm run restore` lists them and brings one back.

`deploy/` holds the Linux service and the Caddy settings.

## Bookings and payments
Guests send a request. It holds the place for 48 hours (Settings) until the house confirms or declines. The site takes no money.
A request sent again because the connection dropped is recognised and counted once.

    REQUESTED -> CONFIRMED -> CHECKED_IN -> CHECKED_OUT
    REQUESTED -> REJECTED, CANCELLED or EXPIRED (an expired one can still be confirmed if its place is free)
    CONFIRMED -> CANCELLED or NO_SHOW

Check-in, check-out and no-show can be taken back. All moves are listed in `NEXT` in `server/lifecycle.js`; nothing else may change a status.
Places are checked inside the same transaction that takes them, and the database itself refuses a night with more places taken than the room has.
Every change is added to a history that cannot be edited. A booking keeps the prices agreed when it was made.

The team writes down what it receives and gives back; the site calculates the status and what is left to pay.
Payment lines are never changed or deleted: a mistake is cancelled by an opposite line. The database enforces this.

## Figures, guests and rooms
`server/reports.js` works out every figure, for the dashboard and the reports. The value of the stays and the money received are always shown apart.
Payments made on Airbnb or Booking are unknown to the site: their nights count as occupied, without an amount.

Each booking belongs to a guest record (`server/guests.js`): same e-mail, or same phone and first name when one of the two has no e-mail.
Erasing a guest removes the person and keeps dates and amounts. Older backups keep them for two weeks, and a restore erases them again. The reasons the team typed
in a booking's history stay. "Years a guest's contact details are kept" (Settings) does it automatically; it is off until the house chooses a number.

Guests can send their identity details from home only once the owner opens that form in Settings: it needs an authorisation of the CNDP first.

Beds and rooms are numbered (`server/places.js`). Giving a number at check-in is optional; availability never depends on it.

## Database updates
Each version of the site brings its database up to date when it starts (`server/migrations.js`). Before changing anything it saves a
checked copy in `DATA_DIR/backups/before-v….db`. A step that fails leaves the data as it was and the site does not start.
To go back: stop the site, put the older version of the code back, and run `npm run restore` with that copy.

## E-mails
Messages wait in the database (`outbox`) and are sent within 30 seconds by `server/mail.js`.
- **Written by the site:** request received, confirmed, declined, changed, cancelled, and a reminder before arrival (Settings, 3 days by default, 0 = none). The house gets new requests, guest cancellations and form messages.
- **The mail server is down, or the password is wrong:** nothing is lost. The site tries again after 30 seconds, then less often, every 15 minutes at most.
- **One message is refused for now:** new tries after 1, 5, 15 and 60 minutes, then 3, 6 and 12 hours.
- **After two days, or at once if the address does not exist:** the dashboard shows the message with the guest's name and phone, so that somebody can call.
- **"Accepted by the mail server" does not mean delivered.** The site cannot see bounces: they arrive in the mailbox of `SMTP_FROM`.
- **Duplicates:** a sent message is never sent again. If the connection drops at the very end of a sending, nobody knows whether it counted: the message leaves again with the same Message-ID, which most mail services show once.

Copies are deleted after 90 days.

## Waves (Open-Meteo)
Open-Meteo's free service is for non-commercial use. In test mode the site uses it; in live mode without a key, the forecast and its section disappear and everything else works.
1. Subscribe at https://open-meteo.com/en/pricing (the plan must include the Marine API).
2. Put the key in `.env` as `WAVE_API_KEY` and restart. It stays on the server.

## Airbnb, Booking.com, Hostelworld
Back office, "Airbnb, Booking": calendars are exchanged by iCal links. Ours are read every 15 minutes; the platforms refresh on
their own schedule, so a small risk of double booking remains. Links must be public `https` addresses: `server/outside.js` refuses
private networks, also through a redirect. Hostelworld needs a channel manager.

A platform often sends our own bookings back to us. An event that arrives on nights already full is treated as such a copy: its nights stay
closed here, but it is not passed on to other platforms. It could also be a real sale, so the team is asked to look before confirming a
request on those nights. If nothing here explains the event for a day, it becomes a normal outside stay.
These links carry closed dates only: no guest names, prices, payments or messages. This is not a channel manager.
When a calendar cannot be read, its last known dates stay closed. After an hour, the dashboard and the requests for that room show a warning.

## Where things are
- `src/sections/`, `src/gl/`: the home page and its 3D. `src/pages/`: the other pages. `src/booking/`: booking and the guest's own page. `src/admin/`: back office.
- `src/i18n/`: original texts in three languages. Changes made in the back office are stored in the database and win over these.
- `server/`: API, prices and availability (`bookings.js`), status changes and modified stays (`lifecycle.js`), history (`history.js`), numbered beds and cleaning (`places.js`), guest records (`guests.js`), figures (`reports.js`), accounts (`accounts.js`, `roles.js`), protections (`headers.js`, `limits.js`, `outside.js`, `vault.js`), payment records (`payments.js`), backups (`archive.js`, `backup.js`, `restore.js`), mail, calendars, back office. `tests/browser/`: journeys in a browser, each in a throwaway house. `shared/`: rules used by both sides.
- Reduced motion, or no usable GPU: visitors get a static version with the same content.
