# Setting up a new house

From an installed site to the first real guest. The installation itself is in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
One installation serves one house: another house gets its own server folder, database and domain.

The site starts in **test mode**, with example rooms and prices. Test bookings never take places from real ones. The dashboard lists what is missing, and
the site refuses to open to real guests until the required points are done.

## 1. Ask the client for this

| | |
|---|---|
| The house | Name in French, English and Arabic, short name, village, city, address, position on the map |
| Logos | Light, on a transparent background: a wide one and a small one. A sharing image of 1200 × 630 |
| Rooms | For each: name, shared or private, number of beds or identical rooms, bathroom, price per night with tax, what it offers, description, photos |
| Prices | Seasons with their dates, codes, activities and their prices |
| Rules | Minimum nights, deposit, refund steps, hours a request is held, check-in and check-out times |
| Contact | E-mail that receives the bookings, phone, WhatsApp, social pages |
| Company | Name, legal form, address, RC, ICE, tourist licence, director, CNDP number |
| Payment | How a deposit reaches the house (bank details), other ways to pay on the spot |
| Mail | An account that may send by SMTP, on the domain of the house if possible |
| People | Who is owner, administrator, team |
| Platforms | iCal links of the Airbnb and Booking listings |
| Documents | Booking conditions and privacy text approved by their adviser |

## 2. Settings

1. **The house** (top of the page). Everything on the site, in the e-mails and exports follows at once.
   - **Currency:** choose it first. Prices keep their figures when it changes, and it is locked once real bookings exist.
   - **Languages:** untick those that are not offered. The main one is for visitors who speak another.
   - **Time zone:** decides when a new day begins.
   - **Position:** the house for the map, and a point at sea for the wave forecast.
   - **Letters:** the beginning of the booking numbers, for example `MIR-7KD42P`.
2. **Contact, hours, booking rules, how guests pay, refund steps, company.**
3. **Online identity form:** leave it closed until the CNDP authorisation has arrived. See [SECURITY_AND_COMPLIANCE.md](SECURITY_AND_COMPLIANCE.md).
4. **Years contact details are kept:** agree on a number with the adviser. `0` keeps them until somebody erases them.

## 3. Rooms and prices

- **Rooms:** change the examples, or delete them and add the real ones. A room that has bookings or a calendar link cannot be deleted: untick "Open for booking". A shared room is sold by the bed, a private one by the room.
- **Seasons and codes:** two seasons should not overlap. If they do, the one that starts first counts.
- **Activities:** things a guest can add to a stay. This is not a surf-school timetable: there are no instructors, no groups and no equipment to assign.
- Then make test bookings and compare each price with the client's own calculation: one night in each season, a stay across two seasons, a code, a group.

## 4. Texts and photos

- **Texts:** the names of the house fill in by themselves. **The sentences that describe the first house do not**: its floors, its farm, its kitchen, its evenings, how far the airport
  is. Read every page and rewrite them, in every language offered. Search for a word at the top of Texts to find a sentence.
- **Search engines:** the section "Search engines: titles and descriptions" holds the titles and descriptions of the pages.
- **Photos:** every place marked "atmosphere image" still needs a real photo. The videos at the top of the home page are files of the site
  (`public/assets/hero.mp4` and `hero-mobile.mp4`), changed by a developer.
- **Legal pages:** replace the drafts with the approved texts.

## 5. Platforms and people

- **Airbnb, Booking:** one line per listing. Paste their link, then paste ours into the listing. Close and reopen a date on each side, and look for it on the other. The platforms can take hours.
- **Team:** one account per person, with the smallest role that is enough.

## 6. Rehearsal, with the client

- [ ] Book from a phone, in each language offered. The house receives the e-mail.
- [ ] Confirm. The guest's e-mail arrives, with the right name, dates, price and contact.
- [ ] Record a deposit, change the dates, check in, record the rest, check out, clean the bed.
- [ ] Cancel another booking as the guest: the refund shown follows the agreed steps.
- [ ] Decline a request, and let one expire.
- [ ] Sign in with a team account: reports and settings are not in the menu.
- [ ] Restore a backup on another computer ([BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md)).
- [ ] The legal points are settled, or the client has decided in writing how to handle those that remain.

## 7. Opening

On the dashboard, open "Test mode". These points are required: rooms, activities, house e-mail, company, mail account, public address. These are only advised: second place for the
backups, WhatsApp, photos, wave key.

Then the owner chooses "Open to real bookings". Test bookings stay visible as such and are not counted in the figures. Make one real booking and cancel it.

**During the first week**, look at the dashboard twice a day, and compare every booking with Airbnb and Booking.

## What stays in the code

A developer is needed for the colours, the fonts, the 3D board, the videos and the order of the sections. The starting values of a new installation are in `shared/property.js`. The house
can change all of them in Settings afterwards.
