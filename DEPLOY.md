# Deploy on your own server (DigitalOcean droplet)

Everything runs in Docker Compose on one server: Postgres with pgvector, the web app, the background
worker, the Telegram bot and Caddy for HTTPS. No Supabase or other hosted service is needed.
Login is our own (email + password, scrypt hashes), CV files live in a Docker volume.

## What you need

- A droplet with Ubuntu 22.04 or newer, 2 GB RAM or more (the image build needs about 2 GB; add swap on a 1 GB droplet).
- Docker with the compose plugin: `curl -fsSL https://get.docker.com | sh`
- A domain (or subdomain) with an A record pointing at the droplet.
- Ports 80 and 443 open in the DigitalOcean firewall.

## First start

```bash
git clone https://github.com/abakhtalovskyi-create/ai-recruiter.git
cd ai-recruiter
cp .env.example .env
nano .env            # DOMAIN, APP_URL, and three random secrets: openssl rand -hex 32
docker compose up -d --build
docker compose ps    # db healthy, migrate exited (0), web / worker / caddy running
```

Open `https://<DOMAIN>`. Caddy gets the certificate by itself on the first request.

First crawl right away, without waiting for the schedule:

```bash
docker compose exec worker pnpm --filter @air/worker once --details 300
```

If the server already runs nginx on 80/443, start without Caddy and proxy to the app yourself:

```bash
docker compose up -d --build --scale caddy=0     # app listens on 127.0.0.1:${WEB_PORT:-3000}
```

## Model access while testing: Claude subscription

No API key is needed for the test phase. On your own computer, signed in to Claude Code with the subscription:

```bash
claude setup-token
```

Put the printed token into `.env` as `CLAUDE_CODE_OAUTH_TOKEN` and run `docker compose up -d`.
CV parsing and application drafts then go through the Claude Code CLI inside the container
(no tools, print mode). When `ANTHROPIC_API_KEY` is set it takes priority; use the API for real users.

With neither set, uploaded CVs wait in a queue for a hand extraction:

```bash
docker compose exec web pnpm tsx scripts/concierge/pending.ts            # list
docker compose exec web pnpm tsx scripts/concierge/pending.ts show <id>   # CV text
```

## Telegram bot (when the token exists)

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in `.env`, then:

```bash
docker compose --profile bot up -d
```

## Schedules (Kyiv time)

Djinni 05:00 and 14:00, Jooble 05:15 (with `JOOBLE_API_KEY`), digest 09:00, reminders 11:00, weekly coach Monday 10:00.

## Updates, logs, backups

```bash
git pull && docker compose up -d --build        # update; migrations run by themselves
docker compose logs -f web worker               # logs
docker compose exec -T db pg_dump -U air air | gzip > backup-$(date +%F).sql.gz   # database backup
docker run --rm -v ai-recruiter_cvdata:/d -v "$PWD":/b alpine tar czf /b/cv-$(date +%F).tgz -C /d .   # CV files
```

Put the two backup lines into cron and copy the files off the server (DigitalOcean Spaces, for example).
The database is not published outside Docker; only the other containers reach it.

## Privacy

CVs are personal data: stored on this server only, consent recorded on upload, export at `/api/me/export`,
full deletion from the profile page. CV text is sent to Anthropic for parsing; say so in the privacy notice.

Leftovers from the earlier hosted plan (`fly.toml`, `packages/db/supabase/`) are unused and can be deleted.
