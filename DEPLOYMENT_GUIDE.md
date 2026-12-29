# Deployment guide

For the person who installs and looks after the server. It describes one arrangement in full: a small Linux server, with Caddy for HTTPS.
Other hosts are covered at the end.

## What you need

| | |
|---|---|
| Server | Debian or Ubuntu, 64 bits, 2 GB of memory, 10 GB of disk. Root access |
| Node | 22.13 or newer. The tests were run with Node 24 |
| Domain | A name whose `A` record (and `AAAA`, if the server has IPv6) points to the server |
| Mail account | One that may send by SMTP. See [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) |
| Second storage | Another disk or a mounted remote folder, for the second copy of the backups |

**Run one copy of the site only.** The data is in one SQLite file, and the limits per visitor are kept in memory. A second copy on the same
folder refuses to start. This suits one surf house. It does not suit several servers sharing the work.

## What was tested, and what was not

- **Tested on Ubuntu 24.04:** installing from the lockfile, all server tests, the build, the service with the limits of `deploy/surfhouse.service`,
  a restart after a crash, a clean stop, and HTTPS through Caddy with a certificate made on the machine.
- **Not tested:** a public server, a certificate from a public authority, real e-mail delivery, and the other hosts named below. Do the checks of
  step 8 on the real server.

## 1. Programs

- Node, from https://nodejs.org/en/download. `node -v` must show 22.13 or newer. The service file expects it at `/usr/bin/node`: check with `which node`.
- Caddy, from https://caddyserver.com/docs/install.
- Git.

Open only the ports that are needed:

    sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable

## 2. A user and two folders

The site runs under its own user, which can sign in nowhere. The code and the data are kept apart, so that an update never touches the data.

    sudo useradd --system --create-home --home-dir /opt/surfhouse --shell /usr/sbin/nologin surfhouse
    sudo chmod 755 /opt/surfhouse
    sudo -u surfhouse git clone <address of the repository> /opt/surfhouse/site
    sudo -u surfhouse install -d -m 700 /opt/surfhouse/data

For a private repository, give the server a read-only deploy key rather than somebody's own password.

## 3. Install and build

    cd /opt/surfhouse/site
    sudo -u surfhouse npm ci
    sudo -u surfhouse npm test
    sudo -u surfhouse npm run build

`npm ci` installs exactly the versions of the lockfile. If a test fails, stop there.

## 4. Settings of the server

    sudo -u surfhouse cp .env.example .env
    sudo -u surfhouse chmod 600 .env
    sudo -u surfhouse nano .env

For this arrangement:

    SITE_URL=https://example.com
    HOST=127.0.0.1
    TRUST_PROXY=1
    DATA_DIR=/opt/surfhouse/data
    BACKUP_COPY_DIR=/mnt/backups/surfhouse

Then the `SMTP_` lines. Every variable is explained in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).

## 5. The service

    sudo cp deploy/surfhouse.service /etc/systemd/system/
    sudo systemctl daemon-reload

The service may write in `/opt/surfhouse/data` and nowhere else. **Allow the second place of the backups too**, or the copies fail:

    sudo systemctl edit surfhouse

    [Service]
    ReadWritePaths=/mnt/backups/surfhouse

The folder must exist and belong to the user `surfhouse`. Then start:

    sudo systemctl enable --now surfhouse
    journalctl -u surfhouse -n 20
    curl http://127.0.0.1:8787/api/health        # {"ok":true}

## 6. HTTPS

Put your domain in `deploy/Caddyfile`, then:

    sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
    sudo systemctl reload caddy

Caddy gets the certificate and renews it. If you add an access log, leave out the part of the addresses after `?`: the link to a guest's
booking holds a private key.

## 7. The first account

    cd /opt/surfhouse/site
    sudo -u surfhouse npm run owner amina "Amina Alaoui"

The command prints a temporary password, valid for 48 hours. Sign in at `https://example.com/admin` and choose another one.
Next comes the house itself: [CLIENT_SETUP_GUIDE.md](CLIENT_SETUP_GUIDE.md).

## 8. Checks on the real server

- [ ] `https://example.com/api/health` answers `{"ok":true}`, and the padlock shows a valid certificate.
- [ ] `http://<address of the server>:8787` does **not** answer from outside.
- [ ] A test request arrives in the back office. Its e-mail arrives at an outside address (Gmail, Outlook), and not in the spam folder.
- [ ] The dashboard shows no "Backups" box, and the folder of the second place holds a `house-….tar.gz` file.
- [ ] That file has been restored once on another machine: [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md).
- [ ] After `sudo reboot`, the site comes back by itself.
- [ ] A copy of the key (`/opt/surfhouse/data/data.key`, or `DATA_KEY`) is kept somewhere safe, away from the backups.

For the e-mails to be trusted, the domain also needs the SPF, DKIM and DMARC records that the mail provider gives.

## Watching over it

- **Is it up?** Let an outside service call `/api/health` every few minutes and warn you. It answers with an error when the database does not.
- **What went wrong?** `journalctl -u surfhouse`. E-mail addresses and booking keys are left out of the errors written there. There is no other
  error reporting.
- **Backups and e-mails** show their problems on the dashboard.
- **Security updates** of the system: `sudo apt install unattended-upgrades`. For the packages of the site, run `npm audit` once a month.

## Updating the site

The site is away for a few minutes, so choose a quiet moment.

    cd /opt/surfhouse/site
    sudo -u surfhouse git rev-parse HEAD          # write this down: it is the way back
    sudo systemctl stop surfhouse
    sudo -u surfhouse npm run backup
    sudo -u surfhouse git pull --ff-only
    sudo -u surfhouse npm ci
    sudo -u surfhouse npm run build
    sudo systemctl start surfhouse
    journalctl -u surfhouse -n 20

A new version may change the database. It does so when it starts, after saving a checked copy named `before-v….db` in `DATA_DIR/backups`.
If a step fails, the data stays as it was and the site does not start.

**To go back:** stop the site, `git checkout <what you wrote down>`, `npm ci`, `npm run build`. If the database had been changed, also restore the
`before-v….db` copy. Bookings received since then are lost with it, so compare with the e-mails.

## Stopping and restarting

`sudo systemctl stop surfhouse` lets the visits, the e-mail and the backup under way finish, 15 seconds at most. After a crash the service starts
again within 5 seconds. Nothing is lost: bookings are written to disk before the guest gets an answer.

## Other hosts

Any host that runs Node and has a **persistent disk** can work (Render, Railway, Fly.io...). None of them has been tried.

- Build command: `npm ci && npm run build`. Start command: `npm start`.
- `DATA_DIR` on the persistent disk. **Without one, every booking disappears at the next update.**
- `TRUST_PROXY=1`, and `HOST` empty. Health check: `/api/health`.
- One instance, no automatic scaling.
- `BACKUP_COPY_DIR` needs a second storage. If the host has none, the owner must download a backup regularly from Settings.
- Creating the first account, restoring and updating need a shell on the server.

A static host (GitHub Pages, Netlify or Vercel without a server) is not enough: the pages would show, but booking would be closed.
