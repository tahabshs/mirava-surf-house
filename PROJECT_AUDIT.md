# Mirava: project audit

Audited on 29 December 2026, at commit `c6c8eff` on `main`. No application code was changed.
**This is the state before the work.** Where things stand now: [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

**Verdict: not ready for real guests.** The foundation is sound and worth keeping. Two defects can sell the same bed twice,
the back office has no user accounts, and the daily work of a surf house (changing a stay, checking a guest in) is missing.

How each finding was checked:

- **Reproduced**: triggered in a throwaway copy with its own database.
- **Read**: seen in the code, not triggered.

Severity: **CRITICAL** can double-book or lose data. **HIGH** must be fixed before real use. **MEDIUM** should be fixed before
the first client. **LOW** can wait.

## 1. Existing architecture

| Part | What it is |
|---|---|
| Public site | React 18, Vite 5, Tailwind 3, GSAP, Lenis, Three.js (loaded separately). 15 public pages in English, French and Arabic |
| Back office | React, at `/admin`, in French and English. 12 screens |
| Server | Node 22.13+, Express 5, one process. `server/` holds about 1,200 lines |
| Database | SQLite through Node's built-in `node:sqlite`. One file, 14 tables |
| E-mail | Nodemailer, with an `outbox` table used as a queue |
| Calendars | iCal import every 15 minutes, iCal export per listing |
| Payment | CMI hosted page, plus a simulated payment in test mode |
| Shared rules | `shared/`: dates, prices, page titles, wave data |

The server decides availability and price; the page only displays them. That split is right and stays.

Repository: branch `main`, one remote, 8 commits, working tree clean, no secrets found in any commit. `.env`, `data/`, `dist/`
and `node_modules/` are ignored. The local database holds example rooms and one test booking, no real customer.

## 2. What works

| Feature | Evidence |
|---|---|
| Clean install from the lockfile, production build | Run in a fresh clone: both succeed |
| Existing server tests | 10 of 10 pass |
| Simultaneous bookings of the same beds | Reproduced: 6 processes competing for 10 stays sold each stay once (10 won, 50 refused) |
| Price calculation: beds, rooms, seasons, extras, promo codes | Covered by tests |
| Price kept on the booking when prices change later | Read: the lines and total are stored |
| Leaving day is free for the next guest; expired holds free their beds | Covered by tests |
| Booking form on a phone, down to the booking page | Reproduced in Chrome, no console error |
| 10 public pages in English and Arabic, at desktop and phone widths | No sideways overflow, no console error |
| 8 back office screens, at desktop and phone widths | No sideways overflow |
| Editing rooms, seasons, codes, activities, texts and photos | Read, plus access tests |
| A guest's page opens only with its private key | Covered by tests |

## 3. What is incomplete

| Area | Missing |
|---|---|
| Reservation life | Changing dates, room or guests; rejecting; check-in; check-out; no-show; cancellation reason; activity history |
| Payments | Payment date, custom methods, who recorded it, payment status, overpayment control |
| Accounts | No users and no roles, only one shared password |
| Dashboard | Outstanding balances, month's bookings, booking value and money received |
| Reservation list | Sorting, pages (stops at 300), date and payment filters |
| Rooms | Facilities, temporary closure with a reason, cleaning status, maintenance |
| Guests | No guest record or stay history |
| E-mails | Rejection, change of booking, arrival reminder |
| Property settings | Name, logo, address, position, currency, time zone, search texts |
| Operations | Migrations, health check, clean shutdown, tested restore, copy of backups off the server |
| Tests | No browser tests in the project; none for payments by staff, mail failure or rate limits |

## 4. Security

| # | Severity | Finding | Checked |
|---|---|---|---|
| S1 | HIGH | Calendar links may point to internal addresses, and redirects are followed. The whole answer is read before its size is checked | Reproduced: the server connected to an internal address |
| S2 | HIGH | One shared password opens everything: identity documents, payments, settings, full database download. No roles | Read |
| S3 | HIGH | Signing out does not end the session. A copied cookie works for up to 12 hours | Reproduced |
| S4 | HIGH | One anonymous visitor can hold every shared bed for 48 hours, for hundreds of nights | Reproduced: 464 nights |
| S5 | HIGH | Identity document numbers are stored in clear text, also in every downloadable backup | Read |
| S6 | MEDIUM | When `ADMIN_PASSWORD` is empty, a working password is printed in the logs | Read |
| S7 | MEDIUM | Sign-in attempts are limited by address only, in memory: a restart clears them, and many addresses bypass them | Read |
| S8 | MEDIUM | No Content-Security-Policy or Permissions-Policy header | Reproduced |
| S9 | MEDIUM | Availability, price, cancel and check-in calls have no limit | Reproduced for availability: 60 heavy calls accepted at once |
| S10 | MEDIUM | With `SITE_URL` empty, links in e-mails use the address of the first request received, which a visitor can choose | Reproduced: the link follows the request |
| S11 | MEDIUM | No record of who did what in the back office | Read |
| S12 | MEDIUM | The development tool (Vite 5) has known flaws, one critical. It affects developers' machines, not the running site: production packages show 0 known flaws | `npm audit` |
| S13 | MEDIUM | The GitHub repository is public: source code, business rules and this audit can be read by anyone | Checked with GitHub |
| S14 | LOW | Some guest calls without a body answer 500 instead of a clear refusal. No detail leaks | Reproduced |

Already sound: SQL values are always bound and column names come from code; editable fields are whitelisted; page data is escaped;
the session cookie is `HttpOnly` and `SameSite=strict`; uploads are checked by content, renamed and size-limited; error
messages reveal nothing internal.

## 5. Database

| # | Severity | Finding |
|---|---|---|
| D1 | HIGH | No migrations. Tables are created if absent, so any change to an existing database would be manual |
| D2 | HIGH | Backups stay on the same disk, leave out uploaded photos, are never checked, and have no restore procedure |
| D3 | MEDIUM | The booking rule against overselling lives only in code. The database itself would accept an oversold night |
| D4 | MEDIUM | No constraint on status, dates, amounts or percentages |
| D5 | MEDIUM | The session signing key is stored in the database, so it is also in every backup |
| D6 | LOW | No index on booking status, hold expiry or payment booking. No effect at this size |

Foreign keys are on, and the integrity checks of the local database pass. SQLite suits one house on one server. It does not suit
several application servers sharing one database. `node:sqlite` is still marked experimental by Node: the Node version must be
pinned and upgrades tested.

## 6. Business logic

| # | Severity | Finding | Checked |
|---|---|---|---|
| B1 | **CRITICAL** | Staff can confirm a request whose hold has run out, even after its beds were given to someone else. Neither time nor availability is checked again | Reproduced: 12 beds confirmed in a 6-bed room |
| B2 | **CRITICAL** | An Airbnb or Booking.com stay that arrives on already full nights is set aside and never counted. If our own booking is then cancelled, those nights are sold again | Reproduced: 2 rooms shown free with the outside guest still in both |
| B3 | HIGH | Any amount can be recorded, on any booking, cancelled ones included. An unknown method becomes "cash" without warning | Reproduced: 1,000,000 MAD on a 4,320 MAD stay |
| B4 | HIGH | Closing a room removes its confirmed bookings from the calendar. Reducing its beds below what is sold gives no warning | Reproduced for closing, read for reducing |
| B5 | HIGH | A confirmed booking can never be modified. Staff must cancel and create it again | Read |
| B6 | MEDIUM | Closing dates over an existing booking gives no warning | Read |
| B7 | MEDIUM | The currency is written into the code. Prices are whole dirhams with one euro rate typed by hand | Read |
| B8 | LOW | Calendar events with a time zone or a repetition rule are read approximately | Read |

## 7. Performance

| # | Severity | Finding |
|---|---|---|
| P1 | LOW | The dashboard and calendar run one query per room and night. Fast enough for one house, simple to group |
| P2 | LOW | First load is about 142 kB compressed, plus 149 kB for the 3D, which is loaded separately |
| P3 | LOW | A year of availability takes about 30 ms to calculate |

Nothing here blocks a launch. Speed under many simultaneous visitors was not tested.

## 8. E-mail and outside services

| # | Severity | Finding | Checked |
|---|---|---|---|
| E1 | HIGH | A mail server outage of about four minutes loses messages for good: 8 tries, 30 seconds apart, then nothing | Reproduced: abandoned after 8 rounds |
| E2 | MEDIUM | "Sent" means the mail server accepted the message, not that the guest received it | Read |
| E3 | MEDIUM | A failed calendar import shows only on its own screen. The dashboard does not warn about old data | Read |
| E4 | MEDIUM | The contact form can fall back to FormSubmit, an outside company that would receive guests' personal data | Read |
| E5 | MEDIUM | Wave data uses Open-Meteo's free service, which its terms reserve for non-commercial use | Terms read |
| E6 | MEDIUM | Google Maps loads on some pages without asking the visitor | Read |

## 9. What to remove, keep and build

**Remove**

- CMI: hosted page, callback, return address, signatures, settings, test payment, payment step, automatic refund wording.
- FormSubmit fallback (E4).
- Six files nothing uses: `src/Booking.jsx`, `src/data.js`, and `Hero`, `Sections`, `Gallery` and `Contact` in `src/components/`,
  plus the image `qqqqq.webp`. The two unused logo files are kept until you say otherwise.

**Keep**

- The visual identity, the 3D home page, the three languages and the booking screens.
- The price engine, the availability transaction, holds, promo codes and seasons.
- Test mode with its go-live checklist: it is what stops example data from reaching real guests.
- Activities as simple extras. They are not a lesson-booking system and must not be sold as one.
- iCal, as an exchange of closed dates. It is not a channel manager.

**Build**: everything in section 3, in the order of `IMPLEMENTATION_PLAN.md`.

## 10. Moroccan law: open points

Nothing below is settled by this software. A Moroccan professional must confirm it.

- **CNDP, law 09-08.** Processing customer data needs a prior [declaration](https://www.cndp.ma/notifier-une-declaration-type-de-declaration-formulaires/).
  Data that includes the national identity card number needs prior [authorisation](https://www.cndp.ma/notifier-une-demande-dautorisation-prealable/),
  answered within two months. The online check-in form collects that number. **Start this now**, or keep the form closed.
- **Data abroad.** [Transfers outside Morocco](https://www.cndp.ma/notifier-une-demande-de-transfert-a-letranger/) follow separate rules.
  Whether foreign hosting or a foreign mail provider counts was not confirmed.
- **Guest declaration.** The [police portal](https://www.stdn.ma/Pages/FAQ.aspx) applies to every type of tourist accommodation and needs its own
  account and security key. Mirava does not connect to it, and no public interface was found.
- **Law 80-14.** An implementing decree (2.23.441) exists. Its obligations were not read in full.

## 11. Production readiness

| Topic | State |
|---|---|
| Double-booking protection | Not ready (B1, B2) |
| Access control | Not ready (S2, S3) |
| Money records | Not ready (B3) |
| Daily operations | Not ready (B4, B5) |
| Backup and restore | Not ready (D2) |
| E-mail | Not ready (E1) |
| Public site and booking form | Good base, needs the changes above |
| Hosting | No hosting files, health check or process manager yet |

**Not tested in this audit:** real e-mail delivery, real Airbnb or Booking.com calendars, CMI, Safari, Firefox, real phones,
heavy traffic, the public site in French, and the quality of the Arabic.

## 12. Priorities

1. Remove online payment, so that no effort goes into code that is leaving.
2. Stop double bookings (B1, B2, D3), then complete the reservation life.
3. Close the security holes and add accounts.
4. Finish the dashboard, then e-mail and calendars.
5. Make the property configurable, test everything, prepare hosting.

The phases and their acceptance criteria are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
