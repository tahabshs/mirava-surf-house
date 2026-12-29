# Security and compliance

Part 1 says how the site protects data, and what it does not protect against. Part 2 lists what Moroccan law asks of the house. **Nothing in this
document is legal advice, and nothing here states that the house complies with the law.** A Moroccan professional must confirm part 2.

## 1. Security

### What protects the site

| Risk | Protection | Checked by |
|---|---|---|
| Stolen or guessed passwords | scrypt; 12 characters at least; common passwords refused; temporary passwords end after 48 hours | tests |
| Many sign-in attempts | 5 in 15 minutes for one account from one place, 20 from one place, 50 for one account from everywhere. Kept in the database, so a restart does not clear them | tests |
| A copied session | Ends after 12 hours, or 4 without use, and at sign-out, password change or role change. Cookie `HttpOnly`, `SameSite=Strict`, and `Secure` over HTTPS. The database holds no usable cookie | tests, and HTTPS run on Linux |
| Staff going beyond their role | Every back-office route names a permission in `server/roles.js`, checked by the server | a test walks every route with every role |
| Actions nobody can explain | Each booking has a history that the database refuses to change. Accounts, settings, exports, identity details opened: activity list, one year | tests |
| Another site acting with somebody's session | Requests from other origins are refused | tests |
| Malicious text or files | Values are always bound in SQL. Pages and e-mails escape what people type. Photos are checked by content, renamed, limited to 12 MB | tests |
| Scripts from elsewhere | Content-Security-Policy allows only our own files, and the Google map once a visitor asks for it. The pages cannot be shown inside another site | tests |
| Calendar links used to reach the internal network | `https` only, public addresses only, checked again at each of 3 redirects at most, the connection is made to the address that was checked, limits on time and size | tests, and tried from the Linux service |
| One visitor blocking the house | 3 open requests per visitor, and limits on every public call | tests |
| Selling a place twice | Checked in the transaction that takes the place, and refused by the database itself | several processes competing for the same nights |
| Identity details in a stolen copy | Encrypted (AES-256-GCM), each tied to its booking. The key is in neither the database nor the backups | tests |
| Personal data in logs | E-mail addresses and booking keys are removed from errors | tests |
| Known flaws in packages | `npm audit`: none on 29 December 2026 | run again every month |

`tests/browser/attack.test.js` also plays a hostile visitor against the built site: other people's files and bookings, false prices, malformed
requests, text that tries to run as a script.

No online payment exists, so the site never sees a card number.

### Known limits

- **No second step at sign-in** (code by phone or app). A strong password is the only lock on an account.
- **A person with many internet addresses** can still place many requests. The house sees them and can decline them.
- **Backups are not encrypted as a whole.** They hold names, contact details and stays in clear. Protect the places where they are kept.
- **Somebody with full access to the server** can read everything, key included.
- **A reason typed by the team** in a booking's history stays after the guest is erased. Never write personal details there.
- **Backups keep erased guests** for `BACKUP_DAYS` (14 days). A restore erases them again when it can.
- **The copies made before an update** (`before-v….db`) follow the same 14 days. The one made when leaving the very first version holds identity details in clear.
- **The link to a guest's booking works like a key.** Whoever has it can see the stay and cancel it.
- **No outside security test** has been done.

### If something goes wrong

1. **Lost phone or doubt about an account:** the owner gives a new temporary password in Team. All sessions of that person end.
2. **A secret was seen** (mail password, wave key): change it at the provider, then in `.env`, and restart.
3. **Data was seen by a stranger:** stop the site, keep the server as it is, note the times, and look at Team, Activity. Ask the legal adviser at once
   whom to inform (CNDP, guests).

Until now no secret has been found in the Git history. The repository on GitHub was public when this was written: **make it private** if the code is to be sold.

## 2. Compliance: what the house still has to do

Read on 29 December 2026. Law 80-14 was read in the French text published by the Ministry of Justice. Its decree (2.23.441) and orders were **not** read in full.

### Guest declaration: law 80-14, articles 36 to 38

| The law asks | What the site does | What the house must do |
|---|---|---|
| Declare guests online every day, on the day they arrive (art. 36) | Nothing is sent to the authorities | Declare on the official portal, [stdn.ma](https://www.stdn.ma/Pages/FAQ.aspx), with the house's own account |
| Ask for identity documents, and have each guest fill in **and sign** an individual form (art. 37) | Can collect the details in advance. It has no signature and does not follow the official form | Check the documents, use the official form, have it signed |
| Keep these forms one year, for the police or the gendarmerie (art. 38) | Deletes its own copy of the details 365 days after the stay (Settings) | Keep the signed forms for one year |

Failing to do so is punished by one to six months of prison, a fine of 50,000 to 100,000 dirhams, or both (art. 48).

### Running the house: law 80-14

- **Permission to operate**, a provisional classification and an insurance contract come before the opening (art. 5 and 16). Opening without permission: 50,000 to 500,000 dirhams (art. 43).
- **The type, name and category** of the classification decision must appear on printed matter and correspondence (art. 14). Write them in the
  company details and, if the adviser says so, in the site's texts. Do not announce a category that was not given.
- **Prices** must be displayed at the reception and in each room, and each client must receive a dated, detailed invoice (art. 17). **The site makes no invoices.**
- **Confirmed bookings** must be honoured (art. 17).

### Personal data: law 09-08 and the CNDP

The forms below are those of the [CNDP procedure of July 2025](https://www.cndp.ma/wp-content/uploads/2025/07/CNDP_Procedure-de-Notification-des-traitements_20250724.pdf).

- [ ] **Customer management:** a declaration. The procedure lists form F-214 (deliberation 32-2015).
- [ ] **National identity card numbers:** a [prior authorisation](https://www.cndp.ma/notifier-une-demande-dautorisation-prealable/), form F-112, answered within two months.
      The online identity form of the site is **closed** until the owner opens it in Settings. **Leave it closed until the authorisation has arrived.**
- [ ] **Data outside Morocco:** a [transfer request](https://www.cndp.ma/notifier-une-demande-de-transfert-a-letranger/), form F-118. A server, a mail provider or a backup abroad may count: ask. The choice of the host depends on it.
- [ ] **Contracts** with the host and the mail provider that include confidentiality.
- [ ] **The CNDP number** in Settings, Company. The privacy page shows it.
- [ ] **Guests' rights:** somebody at the house answers requests to see, correct or erase data. "Erase this guest's details" does the last one.
- [ ] **How long contact details are kept:** choose a number of years with the adviser (Settings). It is off until then.

### Other points for the adviser

- [ ] The booking conditions, cancellation, privacy and legal pages. They are drafts written from the site's behaviour.
- [ ] The rules on consumer protection and distance selling, and how long accounting records are kept. They were not studied.
- [ ] The shorter minimum stay for Moroccan guests, checked with an identity document.
- [ ] The wave forecast: a commercial plan before the opening. Without a key it hides itself.
- [ ] Photos and texts: the right to use each of them.

## What the site keeps, and for how long

| Data | Kept |
|---|---|
| Identity details | 365 days after the stay (Settings) |
| Name, e-mail, phone, notes | Until somebody erases them, or the number of years chosen in Settings |
| Dates, room, amounts, payments | Without limit, without the name once the guest is erased |
| Messages from the site's form | Same rule as the guests |
| Copies of e-mails sent | 90 days |
| Sign-in attempts | 24 hours, with the address made unreadable |
| Activity of the team | One year |
| Page views | Numbers per day and page. No address, no cookie |
| Backups | 14 days (`BACKUP_DAYS`) |
