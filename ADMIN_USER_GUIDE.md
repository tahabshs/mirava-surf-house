# Guide for the owner and the team

How to run the house with the back office. No technical knowledge is needed. **En français : [docs/guide-equipe.md](docs/guide-equipe.md).**

The back office opens in French. "English", at the top of the menu, changes the language.

## Signing in

Open the address of the site followed by `/admin`. Each person has their own account. Do not share it: the history records who did what.

- **First time:** the owner gives you a temporary password, valid for 48 hours. You then choose your own, 12 characters at least.
- **Forgotten:** the owner gives you a new temporary one in Team. An owner who forgot theirs asks the person who looks after the server.
- **Too many tries:** after 5 mistakes, wait 15 minutes.
- **Shared computer:** use "Sign out". Without activity for 4 hours, it closes by itself.

| | Owner | Administrator | Team |
|---|---|---|---|
| Bookings, calendar, arrivals and departures, housekeeping, guests, messages | Yes | Yes | Yes |
| Write down a payment | Yes | Yes | Yes |
| Refunds, corrections, keeping an old price, cancelling a paid stay | Yes | Yes | No |
| Identity details | Yes | Yes | From the day of arrival until the guest leaves |
| Erase a guest's data | Yes | Yes | No |
| Reports, exports, figures of the month | Yes | Yes | No |
| Rooms, prices, codes, texts, photos, settings | Yes | Yes | No |
| Accounts, backups, opening to real guests | Yes | No | No |

**When somebody leaves the house**, the owner opens their account in Team and unticks "May sign in". Their devices are signed out at once.

## Every morning: Today

Start with the framed boxes at the top. They appear only when something is wrong.

- **Check these dates:** more places taken than there are, a stay on Airbnb that no booking explains, or a calendar that cannot be read. Do this first.
- **E-mails:** a message did not leave. Call the guest, then choose "Dealt with", or try again.
- **Backups** (owner): show the message to the person who looks after the server.

Then go down the lists: requests to confirm, arrivals, departures, money still to be paid, refunds to make.

A request holds its place for 48 hours (Settings). Without an answer, the place becomes free again.

## A stay from beginning to end

1. **Request.** Open it, then "Confirm this request" or "Decline". If the site asks you to check on Airbnb or Booking, look there first.
2. **Deposit.** The guest sees how to send it once the stay is confirmed. When the money has arrived, write it down in the booking.
3. **Arrival.** "Check in". The site suggests beds or a room that are ready.
4. **The law, on the same day.** Check each guest's identity document, have them sign their guest form, and declare them on the official portal. Keep the
   signed forms for one year. The site does none of this. See [SECURITY_AND_COMPLIANCE.md](SECURITY_AND_COMPLIANCE.md).
5. **Departure.** "Check out". The beds turn to "To clean" by themselves. Leaving early frees the remaining nights.

Other cases:
- **A guest on the phone or at the door:** "New booking". The price is worked out for you.
- **Nobody came:** "Did not come". The remaining nights become free.
- **Wrong click:** "Take back…" undoes the last step, as long as the place is still free.
- **Declining or cancelling:** write a reason. Only the team sees it, and it stays in the history for good, so never put personal details in it.
- **Moroccan guest:** the minimum stay is shorter. Check the identity document on arrival.

### Changing a stay

"Change the stay": new dates, people, room or activities. The new price shows before you save. Choose the new price, or keep the agreed one. The guest gets
the new details by e-mail. If there is no place, nothing changes.

## Payments

**The site never takes or returns money.** You write down what you received or gave back yourself.

- **Received:** choose payment or deposit, then the amount, the date and how it was paid. Add the reference of the transfer or the receipt.
- **Given back:** return the money first, then record a refund. Until then it stays under "Refunds to make".
- **More than what is owed:** refused, unless you write a reason.
- **Mistake:** "Correct" on that line. It stays visible, crossed out, and an opposite line cancels it. Nothing is erased.

## Calendar and housekeeping

- The figures of each room are the beds or rooms still free. Each status has a colour and a sign, explained under the calendar.
- **Repairs or private use:** close beds or a room, with a reason. If guests have booked those dates, the site shows them first.
- **Housekeeping:** "It is clean" once a bed or room is ready, "Report as dirty" or "Add a note" for a problem. A note does not close the bed for booking: use the calendar.

## Guests and reports

- **Guests:** one card per person, with their stays and a note for the team. "Erase this guest's details" removes the person and keeps the dates and amounts. It cannot be undone.
- **Reports:** choose a period. "Value of the stays" and "money received" are two different figures: do not add them up. The two Excel files are for the accountant.
  Payments made on Airbnb or Booking are not there, because the site does not know them.

## The site itself (owner and administrators)

- **Rooms, Seasons and codes, Activities:** prices include tax. A booking already made keeps its price. Two seasons should not overlap: the one that starts first counts.
- **Texts:** look for a sentence and correct it in the three languages. Empty the field to get the original back. Leave the words in {braces} as they are.
- **Photos:** "Replace". Photos from a phone are made smaller by themselves.
- **Airbnb, Booking:** the exchange carries closed dates only, with a delay. For a last-minute booking, close the dates on the platform too. This is not a channel manager.
- **Settings:** the house, contact, hours, booking rules, refund rules, company. The first setup is explained in [CLIENT_SETUP_GUIDE.md](CLIENT_SETUP_GUIDE.md).

"Accepted by the mail server" means that a message left, not that the guest read it.

## Backups (owner)

A complete backup is made every day. Once a month, open Settings and use "Download a fresh backup" at the bottom. Keep the file away from the house and locked up: it holds your
guests' details.
