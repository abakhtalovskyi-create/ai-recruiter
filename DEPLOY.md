# Deploy

Everything runs from one Docker image: `web` (Next.js), `worker` (pg-boss schedules) and `bot` (Telegram long polling).

## 1. Supabase (EU)
1. Create a project in `eu-central-1`.
2. Apply migrations in order: `DATABASE_URL=<service connection string> pnpm --filter @air/db migrate` (no `AUTH_STUB` on Supabase).
3. Run `packages/db/supabase/setup.sql` in the SQL editor (private `cv` bucket).
4. Auth → URL configuration: Site URL = `APP_URL`, redirect `APP_URL/auth/callback`. Email OTP on.

## 2. Secrets
| Variable | Used by | Where from |
|---|---|---|
| `DATABASE_URL` | all | Supabase → Database → connection string (session pooler) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | Supabase → API |
| `SUPABASE_SERVICE_ROLE_KEY` | web | Supabase → API (server only) |
| `APP_URL` | web, bot | e.g. `https://ai-recruiter.fly.dev` |
| `ANTHROPIC_API_KEY` | web | platform.claude.com. Without it CVs wait for a hand extraction |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_LINK_SECRET` | web, bot, worker | @BotFather; the secret is any 32+ random chars |
| `JOOBLE_API_KEY` | worker | jooble.org/api/about (optional) |
| `WFP_ACCOUNT`, `WFP_SECRET` | web | WayForPay merchant (optional); `PAYWALL=1` to enforce the trial |

`fly secrets set KEY=value ...` — never commit them.

## 3. Run
```bash
fly launch --no-deploy --copy-config
fly secrets set DATABASE_URL=... APP_URL=... # etc.
fly deploy
fly scale count web=1 worker=1 bot=1
fly ssh console -C "pnpm --filter @air/worker once --details 300"   # first crawl now
```

Schedules (Kyiv time): Djinni 05:00 and 14:00, Jooble 05:15, digest 09:00, reminders 11:00, weekly coach Monday 10:00.

## Privacy
CVs are personal data: EU region, private bucket, consent recorded on upload, export at `/api/me/export`,
full deletion from the profile page. Claude Opus 5.6 requires 30-day data retention on the API side;
the privacy notice must say CV text is processed by Anthropic.
