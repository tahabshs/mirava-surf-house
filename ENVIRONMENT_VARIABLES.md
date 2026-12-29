# Environment variables

Secrets and hosting options live in a file named `.env`, next to `package.json`. Everything else is set in the back office.

    cp .env.example .env
    chmod 600 .env          # Linux: only the site's own user may read it

- **Restart the site** after a change.
- **Never commit `.env`**: it is listed in `.gitignore`. Do not send it by e-mail or chat either.
- **Real environment variables win** over the file. On a host with its own settings page (Render, Railway...), use that page and skip the file.
- If a secret has been seen by somebody it was not meant for, change it at its source (the mail provider, Open-Meteo). Deleting the file is not enough.

## Required to open to real guests

| Variable | What it is | Example |
|---|---|---|
| `SITE_URL` | The public address, with `https://` and no slash at the end. Used in the links of e-mails and by search engines | `https://example.com` |
| `SMTP_HOST` | The mail server that sends for the house | `smtp.example.com` |
| `SMTP_PORT` | `465` for a connection encrypted from the start, `587` when it is encrypted afterwards | `465` |
| `SMTP_USER` | The account name, often the full address | `booking@example.com` |
| `SMTP_PASS` | Its password. With Gmail, an "app password", never the normal one | |
| `SMTP_FROM` | The address guests see and answer to. Empty = `SMTP_USER` | `booking@example.com` |

The back office refuses to go live without `SITE_URL` and `SMTP_HOST`. It cannot know whether the password is right: send yourself a test
booking, and look at the "E-mails" box on the dashboard.

## Hosting

| Variable | Without it | When to change it |
|---|---|---|
| `PORT` | `8787` | Another program uses that port, or the host imposes one |
| `HOST` | The site answers on every address of the machine | `127.0.0.1` when the HTTPS proxy runs on the same machine. Otherwise somebody can reach the port directly and go around the proxy |
| `TRUST_PROXY` | Off | `1` when exactly one proxy stands in front of the site. **Leave it empty without a proxy**: visitors could pretend to come from any address and escape the limits |
| `DATA_DIR` | `data`, next to the code | Set it to a folder outside the code, on a disk that survives an update |

`TRUST_PROXY=1` counts one proxy. With two in a row (for example Cloudflare, then Caddy), every visitor behind the first one seems to share its
address, and the limits then block real guests. That arrangement has not been tested.

## Data and backups

| Variable | Without it | Notes |
|---|---|---|
| `DATA_KEY` | A key is made in `DATA_DIR/data.key` the first time one is needed | 32 random bytes in base64: `openssl rand -base64 32`. It encrypts guests' identity details |
| `BACKUP_COPY_DIR` | Backups exist only on the site's own disk | A folder on another disk or a mounted remote storage. It must already exist: the site never creates it, so that a missing disk is noticed |
| `BACKUP_DAYS` | `14` | Days a backup is kept. The last one is never deleted |

About `DATA_KEY`:
- Keep a copy in a safe place, **away from the backups**. Without the key, the identity details in a restored database cannot be read. Together, the two reveal them.
- If `DATA_KEY` is set, `data.key` is ignored. Choose one of the two before the first real guest.
- Changing the key makes the identity details already stored unreadable. The rest of the data is not affected.

## Wave forecast

| Variable | Without it |
|---|---|
| `WAVE_API_KEY` | In test mode the site uses Open-Meteo's free service, which is for non-commercial use only. In live mode the forecast disappears, and everything else works |

The key stays on the server. The plan must include the Marine API: https://open-meteo.com/en/pricing. No paid key has been tried yet.

## For developers

| Variable | Use |
|---|---|
| `BROWSER_CHANNEL` | The browser for `npm run test:browser`: `chrome`, `msedge`... Without it, the first one found |
| `LOCAL_PORT` | Port written in the links of e-mails while `SITE_URL` is empty. `npm run dev` sets it by itself |
