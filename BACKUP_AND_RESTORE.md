# Backup and restore

## What is saved

One file per day, `house-2026-12-29T04-44-20Z.tar.gz` (the time is UTC). It holds:

| In the file | What it is |
|---|---|
| `house.db` | Everything recorded: bookings, guests, payments, history, settings, texts, accounts |
| `uploads/` | The photos added in the back office |
| `manifest.json` | When it was made, the number of lines in each table, and a fingerprint (SHA-256) of every file |

**Not in the file, to be kept separately:**
- **The key** (`DATA_DIR/data.key`, or `DATA_KEY` in `.env`). Without it, the identity details cannot be read. Keep it away from the backups.
- **`.env`**, with the mail password.
- **The code**, which is in Git.

A backup holds guests' names, contact details and stays in clear. Only the identity details are encrypted. Treat the file like the guest register.

## When and where

- **Every day**, by itself. After a failure, the site tries again every hour.
- **In `DATA_DIR/backups`**, and in `BACKUP_COPY_DIR` if it is set. The first is on the same disk as the site: it does not survive the loss of the server.
- **Kept 14 days** (`BACKUP_DAYS`), in both places. The last one is never deleted.
- **On request**: `npm run backup` on the server, or "Télécharger une sauvegarde à jour" at the bottom of Settings (owner only, and recorded in the activity list).

Each backup is opened again before it counts: every fingerprint is compared, and the database is checked. The second copy is compared with the first.
The dashboard warns the owner when a backup fails or is late, when the second place is missing, or when less than 500 MB of disk is left.

## Restoring

Everything recorded **after** the backup is lost from the site. If the present database still works, make a backup of it first.

1. Stop the site: `sudo systemctl stop surfhouse`.
2. List the backups: `npm run restore`.
3. Restore one. Give its name, or the full path of a file from elsewhere:

       cd /opt/surfhouse/site
       sudo -u surfhouse npm run restore house-2026-12-29T04-44-20Z.tar.gz

4. Read what the command says. It ends with what is left to do.
5. Start the site: `sudo systemctl start surfhouse`.
6. Compare the last bookings with the e-mails received, Airbnb and Booking. Enter by hand what is missing.

What the command does:
- It refuses to work while the site is running, and refuses a file that is damaged, altered or not one of ours. Nothing is changed in that case.
- It sets the present data aside in `DATA_DIR/before-restore-…`, and deletes nothing. The site removes that folder after `BACKUP_DAYS`.
- It signs everybody out.
- It holds back the e-mails that were waiting at that time, because they may have left already. They are on the dashboard: send or dismiss each one.
- It erases again the guests erased since that backup, if the present database can still be read. Otherwise it says so.
- It warns when the key on the server cannot open the identity details.

A reminder sent after the backup was made can be sent a second time.

A `before-v….db` copy, saved before an update, is restored the same way. It holds the database only, so the photos in place stay. Put back the
version of the code that goes with it first, otherwise the site updates the database again when it starts.

## On a new server

Follow [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) up to step 4. Put the key in place (`DATA_KEY`, or the file `data.key` in the data folder, readable by the
user `surfhouse` only). Then restore as above, and go on with step 5.

## Test it

A backup nobody has restored is only a hope. **Twice a year**, and once before the opening:

1. Copy the latest file and the key to another computer that has the code.
2. In `.env`, set `DATA_DIR` to an empty folder. **Leave `SMTP_HOST` empty**, so that no guest receives anything from the copy.
3. `npm run restore <file>`, `npm run build`, `npm start`, then open http://localhost:8787/admin.
4. Look for the last booking, open a photo and an identity form.
5. Delete the folder: it holds real personal data.

## What was tested

By `npm test`, on Windows and Linux: a backup restored into an empty folder, then compared line by line and photo by photo; damaged and altered files refused; guests
erased since erased again; old backups removed, never the last; second copy, missing disk. In the browser: the owner's warning and the download.

Not tested: a remote storage (S3, NFS...), a very large number of photos, and a restore on the real server.
