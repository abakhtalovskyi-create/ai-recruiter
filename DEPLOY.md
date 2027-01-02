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

The repository is private, so give the server read access once: run `ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""` on it
and add `~/.ssh/id_ed25519.pub` in GitHub under Settings, Deploy keys (without write access).

```bash
git clone git@github.com:abakhtalovskyi-create/ai-recruiter.git
cd ai-recruiter
./deploy/setup.sh recruiter.example.com     # your domain
```

The script creates `.env` with random secrets, builds the image and starts everything. Running it again is safe:
an existing `.env` is kept. If ports 80/443 already serve other sites, it starts without Caddy and prints
the local address to proxy to from the existing web server.

For a closed test start it as `PRIVATE=1 ./deploy/setup.sh <domain>`: the whole site then asks for one login and password
(`SITE_LOGIN` in `.env`) and tells search engines to stay away. Payment webhooks do not pass either, so empty `SITE_LOGIN`
and run the script again before selling.

On a server where one Caddy serves several projects (our server-2, `/srv/edge`), run the setup once, add
`COMPOSE_FILE=docker-compose.yml:deploy/edge.yml` to `.env`, run it again, copy `deploy/recruiter.caddy` to `/srv/edge/sites/`
and reload that Caddy.

Open `https://<DOMAIN>`. Caddy gets the certificate by itself.

Make yourself an administrator. The command prints a one-time link to set the password:

```bash
docker compose exec web pnpm -s tsx scripts/admin.ts you@example.com
```

The admin panel is at `/admin`: product and system status, users, CV queue, vacancies and crawls, payments.
Without a mail service (below) forgotten passwords go through it too: open the user and create a one-time link.

`./deploy/access.sh you@example.com` does the same and more: it shows the site login and prints the admin link, for several people at once if you list them.

First crawl right away, without waiting for the schedule (about 10 minutes; also a button in the admin panel):

```bash
docker compose exec worker pnpm --filter @air/worker once --details 300
```

## Model access while testing: Claude subscription

No API key is needed for the test phase. On your own computer, signed in to Claude Code with the subscription:

```bash
claude setup-token
```

Or do it all on the server: `./deploy/claude.sh` signs in, saves the token, checks that Claude answers and puts failed CVs back in the queue.

Put the printed token into `.env` as `CLAUDE_CODE_OAUTH_TOKEN` and run `./deploy/setup.sh` again.
CV parsing, the deep read on "My way" and application drafts then go through the Claude Code CLI inside the container
(no tools, print mode). When `ANTHROPIC_API_KEY` is set it takes priority; use the API for real users.

CVs are parsed in the background by the `worker` container. With neither set, they wait in the queue,
and an admin can parse them by hand on the Резюме page or from the shell:

```bash
docker compose exec web pnpm tsx scripts/concierge/pending.ts            # list
docker compose exec web pnpm tsx scripts/concierge/pending.ts show <id>   # CV text
docker compose exec -T web pnpm tsx scripts/concierge/pending.ts apply <id> /dev/stdin < extraction.json
```

## Telegram bot (when the token exists)

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in `.env` and run `./deploy/setup.sh` again:
with a token present it starts the bot too.

## Languages and countries

One site serves every country, there is nothing to install per market. English lives at `/`, Ukrainian at `/uk`; the cabinet has one
address and speaks the language of the account. The country is taken from the account, then from the choice in the browser, then from
Cloudflare's `CF-IPCountry` header when the domain is behind Cloudflare, then from the time zone and the browser's languages. Nobody is
redirected by a guess: the reader sees an offer to switch. Search engines get the pairs of pages from `/sitemap.xml`.

## Letters

Any SMTP account works. Set `SMTP_URL` and `MAIL_FROM` in `.env`; receipts, reminders before a renewal and
password links then go out by themselves. Set SPF and DKIM for the domain of `MAIL_FROM`, or letters land in spam.

## Subscription

1. Fill `SELLER_NAME`, `SELLER_CODE`, `SELLER_ADDRESS` and `SUPPORT_EMAIL`. They appear in the footer, terms and receipts;
   nothing is sold without them. Have a lawyer read `/terms`, `/refund` and `/privacy` first: the texts are drafts.
2. In WayForPay create a merchant for the domain and ask support to turn on regular payments. Put the merchant login in
   `WFP_ACCOUNT`, the secret key in `WFP_SECRET` and the merchant password in `WFP_PASSWORD`.
3. For customers outside Ukraine connect Paddle, which sells in its own name and handles VAT and sales tax. In Paddle: Developer tools,
   Authentication gives the API key (`PADDLE_API_KEY`) and the client-side token (`PADDLE_CLIENT_TOKEN`); Notifications, a new webhook to
   `https://<domain>/api/pay/paddle` with the `transaction.*`, `subscription.*` and `adjustment.*` events gives `PADDLE_WEBHOOK_SECRET`; Checkout settings,
   default payment link is `https://<domain>/pay`. Keep `PADDLE_SANDBOX=1` while trying it with a sandbox account. Products need not be made
   there: the prices are in `packages/core/src/prices.ts`. Fill `SELLER_NAME_EN` and `SELLER_ADDRESS_EN` too, English pages show them.
   With both providers connected, people in Ukraine see hryvnias and everybody else dollars, and can switch.
4. Set `PAYWALL=1`, run `./deploy/setup.sh`, buy a month with a real card, stop the renewal, ask for the refund on the
   subscription page and send it from `/admin/payments`. The stop must say "вимкнено", which means WayForPay confirmed it.

While `PAYWALL=0`, everything is open and free and no price is shown as a condition.

## Guarantee

The plan under "My way" works for everybody. The money-back promise is separate: `GUARANTEE=1` turns it on together with
`PAYWALL=1`, for people outside Ukraine, and for no more than `GUARANTEE_MAX` of them. `GUARANTEE_UA=1` adds Ukraine; have a written opinion of a lawyer
first, because the employment law forbids charging job seekers for finding them a job. Once it is on, `/guarantee` opens and the front page,
the terms and the subscription speak of it. Turning it off hides the offer, and those who already have the guarantee keep it.

- Terms, weeks and shares are in `packages/core/src/path/term.ts`. What a person agreed to is stored with their plan; raise `version` in `packages/db/src/journey.ts` when the rules change.
- A claim stops the renewal and puts every covered payment into `/admin/payments`. Look through a few applications on the person's page before sending.
- Paddle returns card payments for 120 days only. Older ones are sent by a transfer and marked there with a button, so keep a reserve.

## Schedules

Jobs: company pages (Greenhouse, Lever, Ashby, Recruitee, Teamtailor, Workable) 04:20 and 15:20 UTC, Djinni 05:00 and 14:00 Kyiv time, Jooble 05:15 Kyiv time (with `JOOBLE_API_KEY`),
job sites with open feeds (Himalayas, Remote OK, Jobicy) 03:40 and 14:40 UTC.
Himalayas without `HIMALAYAS_API_KEY` (free, himalayas.app/signup/developer) gives about fifty pages a day, shared with every other keyless caller. Remotive and Arbeitnow are ready but off: list them in `FEEDS_AGREED`
only after they have agreed, Remotive because it forbids collecting sign-ups with its jobs, Arbeitnow because it charges for commercial use.
People, each by their own clock: digest 09:00 (daily for subscribers, Mondays for everyone), weekly coach Monday 10:00, reminders 11:00.

## Updates, logs, backups

```bash
git pull && ./deploy/setup.sh                    # update; migrations run by themselves
docker compose logs -f web worker                # logs
docker compose exec backup sh /backup.sh now     # extra backup right now
```

The `backup` container writes a database dump and a CV archive to `./backups` once a day and keeps them for
`BACKUP_KEEP_DAYS` (7 by default, the period promised on the privacy page). They are on the same server, so also
turn on DigitalOcean droplet backups or copy the folder elsewhere.

Restore the database from a dump:

```bash
./deploy/restore.sh backups/db-<date>.dump       # the current database is renamed and kept, not dropped
```

Once the restored data looks right, drop the kept copy (its name is printed at the end), because it still holds personal data:
`docker compose exec db dropdb -U air air_old_<stamp>`.

The database is not published outside Docker; only the other containers reach it.

## Privacy

CVs are personal data. The privacy page says the server is in the EU, so use an EU region (Frankfurt or Amsterdam).
They are stored on this server only, consent recorded on upload, export at `/api/me/export`,
full deletion from the profile page. CV text is sent to Anthropic for parsing, and facts, answers and step notes for the deep read; the privacy notice says so.

Leftovers from the earlier hosted plan (`fly.toml`, `packages/db/supabase/`) are unused and can be deleted.
