# Release checklist

29 December 2026, version `03a19c9` of the code.

**Ready for staging: yes.** It can be put on a real server, in test mode, and tried by the house.
**Ready for production: no.** No critical or high-severity defect that we know of is open, but the site still lacks things that only the
house can give, and some checks need the real server. They are listed in [What stands before the opening](#what-stands-before-the-opening).

| State | Meaning |
|---|---|
| **PASS** | Works, with the evidence named |
| **FAIL** | Asked for, and not met |
| **NOT TESTED** | Built, but only a real server, account, device or person can prove it |
| **BLOCKED** | Waits for something from the house or from outside |

"Test" means an automatic test kept in the project: `server/*.test.js` or `tests/browser/*.test.js`.

## Test results

| Check | Result |
|---|---|
| Fresh copy from GitHub, `npm ci`, build | Works, with the lockfile and no older `node_modules` |
| `npm test`: rules of the server | 111 of 111 |
| `npm run test:browser` in Chrome | 31 of 31 |
| The same in WebKit (the engine of iPhones) and Firefox | 31 of 31 in each, on Windows |
| `npm audit` | No known flaw |
| Linux (Ubuntu 24.04, Node 24) | Install and build work. Server tests: 111 of 111, three times in a row. An earlier run on the busy computer went over a time limit of 30 seconds, now 120 |
| Linux service with its limits, behind Caddy with a local certificate (version `2cb3e6e`) | Starts, restarts after being killed, stops cleanly, refuses a second copy, saves and restores |
| Update of a copy of the first database | Every step passes, no broken link, the booking it held is kept |
| 50 visitors at once for 15 seconds | About 180 answers per second, none failed, 99% under 0.6 s |
| First visit on a slowed-down phone profile (10 Mbit/s, processor 4 times slower) | Logo at 0.6 s, home page complete at about 5.5 s, booking page visible at 0.5 s |

The last two are measures on one computer, not on the final server or a real phone.

## 1. Product

| Requirement | State | Evidence |
|---|---|---|
| Rooms, photos, facilities and prices shown | PASS | Browser tests. The content itself is example content: see section 14 |
| Dates, guests, room, price, request | PASS | Browser tests in English, French and Arabic, on desktop and phone |
| Policies readable before booking | PASS | Terms and cancellation pages, accepted in the form |
| Contact form | PASS | Stored in the back office even without a mail account |
| WhatsApp, e-mail and social links | BLOCKED | The house's number and addresses are missing |

## 2. Audit

| Requirement | State | Evidence |
|---|---|---|
| Audit, then plan, before any change | PASS | [PROJECT_AUDIT.md](PROJECT_AUDIT.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) |
| Critical and high findings closed | PASS | 2 critical and 11 high, each covered by a test or by a run on Linux |
| Medium findings closed | BLOCKED | 17 of 18 are closed or documented. S13 is open: the GitHub repository is public, and only its owner can change that |
| Low findings | PASS | S14, D6 and B8 closed. P1 to P3 (speed of the dashboard) accepted for one house |

## 3. Payments

| Requirement | State | Evidence |
|---|---|---|
| Online payment removed, with its data and settings | PASS | Tests of the database update. Only the step that converts old databases still names it |
| Amount, date, method, reference, note, author | PASS | `payments.test.js`. Other methods are added in Settings |
| Total, received, balance and status calculated | PASS | `payments.test.js`, all five statuses |
| Opening a booking never marks it as paid | PASS | `payments.test.js` |
| Above the total: refused without a written reason, by an administrator | PASS | `payments.test.js`, `accounts.test.js` |
| Refunds by hand, records never erased | PASS | `payments.test.js`; the database refuses changes |

## 4. Reservations

| Requirement | State | Evidence |
|---|---|---|
| Eight statuses, only the allowed changes | PASS | `lifecycle.test.js` |
| No double booking, also at the same instant | PASS | `race.test.js`: five programs fight for the same nights. The database refuses an oversold night by itself |
| Holds expire and free their place | PASS | `server.test.js`, browser test |
| Late confirmation checked again | PASS | `lifecycle.test.js`; this was critical defect B1 |
| Change of dates, room or guests, with the new price first | PASS | `lifecycle.test.js`, browser test |
| Cancellation, reasons, history | PASS | `lifecycle.test.js`, browser test |

## 5. Back office

| Requirement | State | Evidence |
|---|---|---|
| Figures of the dashboard | PASS | `office.test.js` compares them with the database |
| Search, filters, order, pages, manual booking | PASS | `office.test.js`, browser test |
| Calendar with a mark for each status, closures, maintenance | PASS | `office.test.js`; seen on desktop and phone |
| Rooms, facilities, photos, temporary closure | PASS | `office.test.js`, `security.test.js` |
| Arrival, departure, no-show, cleaning, notes | PASS | `office.test.js`; browser test on a phone |
| Reports: value of stays and money received kept apart | PASS | `office.test.js`, worked out by hand |
| Easy for staff without training | NOT TESTED | Nobody from a surf house has used it yet |

## 6. Prices

| Requirement | State | Evidence |
|---|---|---|
| Nights, seasons, date limits, rounding | PASS | `pricing.test.js` |
| Promo codes: dates, limits, wrong codes | PASS | `pricing.test.js` |
| Same price everywhere, calculated by the server | PASS | `pricing.test.js`; a false price is refused in `attack.test.js` |
| Agreed prices never move | PASS | `pricing.test.js` |
| Currency chosen, fixed after the first real booking | PASS | `property.test.js` |
| The house's own prices give the expected totals | BLOCKED | Real prices are missing |

## 7. E-mail

| Requirement | State | Evidence |
|---|---|---|
| Request, confirmation, refusal, cancellation, change, reminder | PASS | `mail.test.js`, in the guest's language |
| Breakdowns, new tries, no duplicates | PASS | `mail.test.js`, against a mail server that fails |
| Nothing claimed as delivered | PASS | The site says "accepted". It cannot see messages that bounce |
| Real messages reach Gmail and Outlook, outside spam | BLOCKED | A mail account and the records of the domain are missing |

## 8. Guests

| Requirement | State | Evidence |
|---|---|---|
| Contact, stays, notes | PASS | `office.test.js` |
| Identity details encrypted, limited by role and dates | PASS | `accounts.test.js` |
| Erasing a guest, limits in time | PASS | `office.test.js`, `backup.test.js`. The number of years for contacts is to be chosen by the house |
| Online identity form closed until authorised | PASS | Browser test. Closed by default |
| Compliance with laws 80-14 and 09-08 | BLOCKED | Declarations, authorisation and a professional's opinion: [SECURITY_AND_COMPLIANCE.md](SECURITY_AND_COMPLIANCE.md) |

## 9. Security

| Requirement | State | Evidence |
|---|---|---|
| Passwords, sessions, sign-out, limits on attempts | PASS | `accounts.test.js` |
| Owner, administrator and team checked by the server | PASS | A test walks every back-office route with every role |
| Injection, scripts, false fields, other people's bookings, file paths | PASS | `security.test.js`, `attack.test.js` |
| Limits on calls and sizes, safe errors, strict headers | PASS | `security.test.js`, `attack.test.js` |
| Photo uploads | PASS | `security.test.js` |
| Calendar links cannot reach private networks | PASS | `security.test.js`, and tried from the Linux service |
| No secret in the code or in the Git history | PASS | Searched on 29 December 2026 |
| Test by an outside specialist | NOT TESTED | None was done |

## 10. Data and backups

| Requirement | State | Evidence |
|---|---|---|
| Constraints, links, indexes | PASS | `migrations.test.js`, `lifecycle.test.js` |
| Updates with a copy first; a failure changes nothing | PASS | `migrations.test.js` |
| Daily backup of data and photos, checked, kept 14 days | PASS | `backup.test.js` |
| Restore on another computer | PASS | `backup.test.js`, and on Linux |
| Copy to a second place | PASS | `backup.test.js`, with a second folder |
| Copy to a remote storage service | NOT TESTED | None has been chosen |
| Limits of SQLite documented | PASS | [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md); a second copy of the site refuses to start |

## 11. Outside calendars

| Requirement | State | Evidence |
|---|---|---|
| Dates imported and exported, last success and errors shown | PASS | `server.test.js`, `mail.test.js` |
| A calendar that fails keeps its dates closed | PASS | `mail.test.js`, `security.test.js` |
| Never presented as a channel manager | PASS | Texts of the back office and the guides |
| Exchange with real Airbnb and Booking listings | NOT TESTED | Needs the house's listings |

## 12. What had to go

| Requirement | State | Evidence |
|---|---|---|
| Card payment, unused files, outside form service | PASS | Commits `dea1273`, `5b42f57`, `c191c37` |
| No invented reviews | PASS | None in the code |
| Forecast respects its commercial terms | PASS | Without a paid key it hides itself once the site is open: `mail.test.js` |
| Activities not sold as a surf-school timetable | PASS | They are simple extras, and the guides say so |

## 13. Settings for another house

| Requirement | State | Evidence |
|---|---|---|
| Names, logos, address, contacts, currency, time zone, languages, rules, search texts | PASS | An invented house runs from settings alone: `property.test.js`, `second-house.test.js` |
| Photos | PASS | Changed in the back office |
| Film at the top of the home page | FAIL | Two files that a developer replaces. It cannot be changed from the back office |

## 14. Public site

| Requirement | State | Evidence |
|---|---|---|
| Desktop and phone, three languages, right to left in Arabic | PASS | Browser tests. The home page was also looked at from 360 × 640 to 1360 × 900, and with the phone held sideways |
| Loading, empty, error and success messages | PASS | Browser tests, database failure included |
| Accessibility rules a machine can check (WCAG 2.2 AA) | PASS | `access.test.js`, every public page and back-office screen |
| Use with a screen reader, by a person | NOT TESTED | |
| Real iPhones and Android phones | NOT TESTED | Only their engines, on a computer |
| Quality of the Arabic | NOT TESTED | To be read by a native speaker |
| No example content left | BLOCKED | Rooms, prices and photos are examples. The site refuses to open while example rooms or prices remain; missing photos only give a reminder |

## 15. Speed and code

| Requirement | State | Evidence |
|---|---|---|
| Public pages fast enough for one house | PASS | Measures above |
| Rules in one place | PASS | Prices, availability and statuses each have one file on the server |
| Queries of the dashboard | PASS | Reviewed. One query per room and night remains, which is fine for one house and not for a large hotel |

## 16. Tests

| Requirement | State | Evidence |
|---|---|---|
| Server, browser and complete journeys | PASS | Results above |
| Failure of the database and of the mail server | PASS | `guest.test.js`, `mail.test.js` |
| Two guests, same room, same dates | PASS | `guest.test.js`, `race.test.js` |

## 17. Hosting

| Requirement | State | Evidence |
|---|---|---|
| Service, HTTPS, health check, clean stop, logs | PASS | Run on Linux with a local certificate |
| Six guides | PASS | Linked from [README.md](README.md) |
| Public server, domain and certificate | BLOCKED | Not chosen yet |
| Warning when the site is down | BLOCKED | An outside service must call `/api/health` |
| Render, Railway, Fly.io | NOT TESTED | |

## 18 to 20. Git and working rules

| Requirement | State | Evidence |
|---|---|---|
| Existing identity and remote, one commit per unit, no forced push | PASS | Git history |
| No secret, database, backup or private data committed | PASS | Checked before each commit |
| Phases in the agreed order, approval before irreversible changes | PASS | [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) |

# Final report

## What changed

- **Removed:** card payment and its data, the shared password, the outside form service, files no page used.
- **Reservations:** eight statuses, changes to a stay, reasons, history, and two protections against double booking.
- **Back office:** dashboard, reservations, calendar, rooms, numbered beds, cleaning, guests, payments, reports, team.
- **E-mail:** six kinds of message to guests, new tries for two days, warnings on the dashboard.
- **Security:** personal accounts with three roles, sessions that really end, encrypted identity details, safe calendar links, limits, strict headers, activity list.
- **Data:** checked updates, daily backups with photos, tested restore.
- **Any house:** names, prices, texts, photos and rules come from the settings.
- **Public site:** clearer booking, accessibility faults corrected, a faster first visit, a 3D board that leaves the words free on low phones.

## What stands before the opening

Needed:

1. The real rooms, prices, activities and photos, then a comparison of the prices with the house's own calculations.
2. The company details, and the legal pages approved by a Moroccan professional.
3. The CNDP declaration, and an answer about data kept outside Morocco. The choice of the host depends on it.
4. The permission, insurance and guest declaration required by law 80-14. These are duties of the house.
5. A server, a domain, a mail account and its SPF, DKIM and DMARC records.
6. The checks of [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), section 8, on that server, including one restored backup.
7. The rehearsal of [CLIENT_SETUP_GUIDE.md](CLIENT_SETUP_GUIDE.md), section 6, with the team and on their own phones.

Strongly advised:

- Make the GitHub repository private before selling the product.
- A second place for the backups, and a service that warns when the site is down.
- A security test by an outside specialist, before several houses use it.
- A paid wave data plan, or no forecast.

## To settle with the surf house

- Do guests really pay by the bed in shared rooms and by the room in private ones?
- Minimum stay, deposit, cancellation steps, and how long a request is held.
- Who receives which role, and who answers requests during the night and on holidays.
- Which Airbnb and Booking listing belongs to which room.
- How many years guests' contact details are kept.
