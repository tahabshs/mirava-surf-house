# Mirava: implementation plan

Based on [PROJECT_AUDIT.md](PROJECT_AUDIT.md). Codes such as B1 refer to its findings.

**Rules for every phase.** The stack stays: React, Express, SQLite. Each phase ends with its tests passing, a review of the
changes, one or more commits, and a push. A phase is finished only when every criterion below it is met.

## Decisions needed before the work starts

These change access or data in ways that are hard to undo.

### A. Accounts replace the shared password

Today one password from `.env` opens everything. The plan is one account per person, with three roles.

| | Owner | Admin | Staff |
|---|---|---|---|
| Reservations, calendar, check-in and check-out | Yes | Yes | Yes |
| Record a payment | Yes | Yes | Yes |
| Refunds, corrections, amounts above the total | Yes | Yes | No |
| Identity details of guests | Yes | Yes | Only for guests arriving or staying |
| Rooms, prices, codes, texts, photos | Yes | Yes | No |
| Reports and exports | Yes | Yes | No |
| Property settings, calendar links | Yes | Yes | No |
| Accounts, backups, opening to real bookings | Yes | No | No |

**Impact:** the shared password stops working. The first owner account is created with a command on the server.
Passwords are hashed with scrypt, which is built into Node. Sessions are stored on the server, so signing out really ends them.

### B. The database is migrated

| Today | Becomes |
|---|---|
| `requested`, `confirmed`, `cancelled`, `expired` | `REQUESTED`, `CONFIRMED`, `CANCELLED`, `EXPIRED` |
| `pending` (waiting for the card payment) | `EXPIRED`, because that step no longer exists |
| none | `REJECTED`, `CHECKED_IN`, `CHECKED_OUT`, `NO_SHOW` |
| Received payments | Kept, with date, method, note and author added |
| Unfinished, refused or conflicting CMI attempts, bank order numbers | Removed |
| Amount due online | Removed |

**Impact:** the removed columns come back only by restoring a backup. A verified copy is made automatically before migrating.
Your database holds one test booking, so nothing real is at risk today.

## Phase 1: audit

- [x] Whole project read, main defects reproduced in a throwaway copy
- [x] `PROJECT_AUDIT.md` and this plan

## Phase 2: remove online payment (done)

1. Numbered migrations, with an automatic backup before each run (D1).
2. Remove CMI, the test payment, the payment step, their settings and wording in three languages.
3. A request holds the place until the house answers. The deposit percentage stays as an amount the house may ask for.
4. Payment records with amount, date, method, reference, note and author. Status and balance are calculated (B3).
5. Remove the unused files listed in the audit.

**Done when**
- No trace of CMI, card payment or automatic refund remains in code, texts or settings.
- The migration is tested on a copy of the current database, and a failed migration leaves the original intact.
- `UNPAID`, `DEPOSIT_RECEIVED`, `PARTIALLY_PAID`, `FULLY_PAID` and `REFUNDED` each have a test.
- A payment above the total is refused without an authorised adjustment. Corrections add a line and never erase one.

## Phase 3: reservation engine (done)

1. Check time and availability again at confirmation (B1). Count outside stays in every case (B2).
2. A database trigger refuses any oversold night, whatever the code does (D3).
3. Allowed status changes in one place, with reasons for rejection and cancellation.
4. Change dates, room or guests, with a new price shown before saving.
5. History of every change. Warning when closing a room or dates that hold bookings (B4, B6).

**Done when**
- The two reproduced double bookings are now tests, and they pass.
- Competing requests, competing changes, and a request against a confirmation never oversell.
- Moving a stay to full dates is refused and leaves the booking unchanged.
- Changing room prices never changes an existing booking.

## Phase 4: security (done)

1. Accounts, roles, server-side sessions, password change and reset by the owner (S2, S3, S6).
2. Sign-in limits by account and address, kept in the database (S7).
3. Calendar links: HTTPS only, every resolved address checked, connection made to the checked address, redirects checked
   again, limits on time and size (S1).
4. Limits on public calls, and a cap on unanswered requests per contact and address (S4, S9).
5. Identity details encrypted with a key kept outside the database (S5). Session key out of the database (D5).
6. Security headers, origin check, activity log, Vite upgrade (S8, S10 to S12, S14).

**Done when**
- Every back office address is tested against each role and against no account.
- Calendar links to loopback, private, link-local and metadata addresses are refused, directly, by name and by redirect.
- A cookie copied before signing out no longer works.
- No CRITICAL or HIGH security finding remains open.

## Phase 5: back office (done)

1. Dashboard: arrivals, departures, requests, occupancy, unpaid balances. Booking value and money received shown separately.
2. Reservations: search, filters, sorting, pages, details, changes, history.
3. Calendar: a distinct mark for each status, closures and maintenance.
4. Rooms: facilities, temporary closure, cleaning status, staff notes.
5. Guests: contact details, stays and notes. Reports by period.

**Done when**
- Each daily task works at desktop and phone width: confirm, reject, change, record a payment, check in, check out.
- Every figure on the dashboard is checked against the database in a test.
- Every destructive action asks for confirmation in the page, not in a browser prompt.

## Phase 6: e-mail and calendars (done)

1. Longer spacing between tries, over two days, with an alert on the dashboard (E1). No duplicate messages.
2. New messages: rejection, change, arrival reminder.
3. Calendar sync: last success and errors on the dashboard (E3), wording that never suggests a channel manager.
4. Remove FormSubmit (E4). Wave forecast off in live mode without a commercial key (E5).

**Done when**
- A test with a mail server that fails, then recovers, delivers each message once.
- An unreachable calendar keeps its last known dates closed and shows a warning.

## Phase 7: property settings and public site (done)

1. One place for name, logo, address, position, contacts, currency, time zone, languages, times, policy, images and search texts.
2. Site, e-mails, calendars, exports and search data all read from it.
3. Map loaded only after a click (E6). Clearer booking steps, errors and empty states.

**Done when**
- A second, invented property runs from settings alone, with no "Mirava" left on its pages or in its e-mails.
- The booking journey passes in English, French and Arabic at phone and desktop width.

## Phase 8: tests and preparation for hosting (done)

1. Browser tests of the complete journeys and of accessibility, kept in the project.
2. Backup of database and photos, verification, restore, retention, copy to another place (D2).
3. Health check, clean shutdown, logs without personal data.
4. The six guides requested: deployment, environment variables, backup, security and compliance, administration, client setup.

**Done when**
- Install, tests and build pass from a fresh clone.
- A backup is restored into an empty folder, and the restored site is compared with the original.

## Phase 9: release (done)

[RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md), with PASS, FAIL, NOT TESTED or BLOCKED and the evidence for each requirement, then the final report.

## What only the house can provide

Real rooms, prices and photos. Company details. A mail account. A domain and a host. The CNDP authorisation. A Moroccan
professional's review of the legal pages. A paid wave data plan, if the forecast is kept.
