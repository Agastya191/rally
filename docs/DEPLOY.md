# Running Rally 24/7

**Recommendation: a small Linux VPS** (Hetzner, DigitalOcean, Vultr or similar; the smallest plan of 1 vCPU
and 1–2 GB RAM is plenty) running Rally under `systemd`.

Why: Rally keeps its data in a SQLite file, so it needs a disk that persists across restarts and deploys.
A VPS gives you that by default, costs a few dollars a month, and has no sleep or cold starts. Platform
services (Railway, Fly.io, Render) also work, but only if you attach a persistent volume and set `DATA_DIR`
to it. Without a volume, every redeploy wipes all events.

## One-time setup (Ubuntu 24.04)

Run these on the server as a user with sudo.

```bash
# 1. Node.js 22 and build tools (better-sqlite3 is a native module)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs build-essential python3 sqlite3 git

# 2. A dedicated user with no login shell, and an app folder
sudo useradd --system --create-home --home-dir /opt/rally --shell /usr/sbin/nologin rally

# 3. Get the code (from your private repo, or copy it with rsync, see "Updating" below)
sudo -u rally git clone <YOUR_REPO_URL> /opt/rally/app
cd /opt/rally/app

# 4. Install and build
sudo -u rally npm ci
sudo -u rally npm run build

# 5. Create .env (paste your values in the editor). Keep GUILD_ID empty in production.
sudo -u rally cp .env.example .env
sudo -u rally nano .env          # set DISCORD_TOKEN, CLIENT_ID, and DATA_DIR=/opt/rally/data
sudo chmod 600 .env

# 6. Register slash commands globally (once, and again whenever commands change)
sudo -u rally npm run deploy
```

If you used `GUILD_ID` while testing, those test-server commands stay registered alongside the global ones and
show up twice in your test server. To remove them, run this once from your dev machine, where `.env` still has
`GUILD_ID` set: `npm run deploy:clear`.

## Run it as a service

Create `/etc/systemd/system/rally.service`:

```ini
[Unit]
Description=Rally Discord bot
After=network-online.target
Wants=network-online.target

[Service]
User=rally
WorkingDirectory=/opt/rally/app
ExecStart=/usr/bin/node --env-file=.env dist/index.js
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/opt/rally/data
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo mkdir -p /opt/rally/data && sudo chown rally:rally /opt/rally/data
sudo systemctl daemon-reload
sudo systemctl enable --now rally
sudo journalctl -u rally -f      # watch logs; look for "Ready as Rally#…"
```

## Log retention

The privacy policy says logs are kept for up to 30 days. Make the server enforce that:

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nMaxRetentionSec=30day\n' | sudo tee /etc/systemd/journald.conf.d/retention.conf
sudo systemctl restart systemd-journald
```

## Backups

SQLite needs `.backup` (not a plain file copy) while the bot is running. Daily backup, keeping 14 days:

```bash
sudo mkdir -p /opt/rally/backups && sudo chown rally:rally /opt/rally/backups
sudo -u rally crontab -e
# add this line:
15 3 * * * sqlite3 /opt/rally/data/rally.db ".backup /opt/rally/backups/rally-$(date +\%F).db" && find /opt/rally/backups -name 'rally-*.db' -mtime +14 -delete
```

Copy backups off the server too (for example with your VPS provider's snapshot feature). Whatever retention
you pick here goes in the privacy policy.

## Updating

```bash
cd /opt/rally/app
sudo -u rally git pull
sudo -u rally npm ci
sudo -u rally npm run build
sudo -u rally npm run deploy     # only if commands changed
sudo systemctl restart rally
```

## Security checklist

- `.env` is `chmod 600` and owned by `rally`; never commit it
- Use SSH keys, disable password login, and enable the provider firewall (Rally needs no inbound ports)
- Turn on automatic security updates: `sudo apt-get install -y unattended-upgrades`
- If the token ever leaks: Developer Portal → Bot → Reset Token, update `.env`, then `sudo systemctl restart rally`
