# AI recruiter for digital roles

A candidate-loyal job-search agent: it finds real, open roles that fit, writes applications only from facts the person can prove, and coaches them week by week to an offer. Plan and spec: "AI-рекрутер для діджитал-фахівців: план і ТЗ".

## What is here (week 1 of the roadmap)

| Path | What it does | Spec module |
|---|---|---|
| `packages/core/src/ingest` | Read-only adapters for the public Greenhouse, Lever, Ashby, Recruitee, Teamtailor and Workable job feeds, normalised to one `Job` shape; `crawl()` with bounded concurrency where one failing board never stops the rest | M3 |
| `packages/core/src/profile/skills.ts` | Dictionary of canonical digital skills; required vs nice-to-have split | M1, M3 |
| `packages/core/src/profile/ledger.ts` | Fact-ledger guard: blocks CV lines that cite nothing, cite unconfirmed facts, or add numbers or skills the person never stated | M4 |
| `packages/core/src/score/ghost.ts` | Explainable ghost-job risk (age, reposts, talent-pool wording, missing salary where the law requires it) | M3 |
| `packages/core/src/score/match.ts` | Hard filters (role, format, work authorisation, level, salary floor) plus a 0–100 fit score with matched, missing and unproven skills | M3 |
| `packages/core/src/score/diagnostic.ts` | The free diagnostic: eligible and strong jobs in the last 30 days, ghost share, salary quartiles (only from 5+ real salaries), top skill gaps | M2 |
| `packages/db/migrations` | Postgres 16 + pgvector schema with row-level security on every user table | data model |
| `packages/core/src/ingest/djinni.ts` | Djinni: list pages (schema.org JSON-LD) plus job pages for publish date, views, applications and recruiter response activity | M3 |
| `packages/core/src/ingest/feeds.ts` | Job sites with open feeds: Himalayas, Remote OK, Jobicy; Remotive and Arbeitnow after they agree (`FEEDS_AGREED`). The file says what each site allows | M3 |
| `packages/core/src/ingest/dou.ts` | DOU vacancy RSS per category (research only until DOU agrees: its terms forbid automated collection) | M3 |
| `scripts/ua/` | Ukrainian market test: `run.ts` crawls, `enrich.ts` fills job-page stats, `report.ts` re-runs the diagnostic on saved jobs | M2 |
| `scripts/diagnose.ts` | Runs the diagnostic live against US ATS boards | M2 |

Everything is deterministic code; LLM steps (CV parsing, tailoring, coaching) plug in on top and must pass `checkLines()`.

## Run

```sh
pnpm install
pnpm test          # the tests on recorded API-shaped fixtures
pnpm typecheck
pnpm tsx scripts/diagnose.ts scripts/boards.json scripts/sample-profile.json   # needs network access to the three ATS APIs
NODE_USE_ENV_PROXY=1 pnpm tsx scripts/ua/run.ts > out.json      # Ukrainian test, ~5 minutes at 1 request/second
```

## Rules this code keeps

- Only public, documented, key-less board APIs. No LinkedIn scraping, no submitting on anyone's behalf: the person clicks Submit.
- No invented facts or numbers in anything sent to an employer.
- Market numbers come only from postings we actually crawled; no salary figure from fewer than 5 postings.

## Concierge diagnostic (one real person)

1. Get the CV text: `pdftotext cv.pdf cv.txt` or `pandoc cv.docx -t plain -o cv.txt`.
2. Extract: `extractCv(text)` in `packages/core/src/llm/cv-extract.ts` (Claude structured outputs; `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`), or fill `CvExtraction` by hand. Example: `scripts/concierge/sample/`.
3. `pnpm tsx scripts/concierge/diagnose-person.ts extraction.json prefs.json jobs.json > report.md`, read it, then send.

## Running on a server

Everything runs with Docker Compose on your own server, see [DEPLOY.md](DEPLOY.md):
`./deploy/setup.sh <domain>`.

## Running the product locally

Needs Postgres 16 with pgvector.

```bash
createdb air_dev
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/air_dev
pnpm --filter @air/db migrate
NODE_USE_ENV_PROXY=1 pnpm --filter @air/worker once --query Python --details 20   # one crawl now
NODE_USE_ENV_PROXY=1 pnpm --filter @air/worker once --boards                     # company pages, about 8 thousand jobs
NODE_USE_ENV_PROXY=1 pnpm --filter @air/worker once --feeds --pages 1           # job sites with open feeds, a quick look
pnpm --filter @air/worker start                  # scheduler, see DEPLOY.md
cp apps/web/.env.example apps/web/.env.local && pnpm --filter @air/web dev
```

- `apps/web`: Next.js app, one site for every country: English at `/`, Ukrainian at `/uk`, see "Languages and countries". Registration and login (email + password), CV upload (PDF/DOCX/TXT), fact confirmation,
  report, ranked vacancies with save/skip, drafts, application tracker, interview prep, billing, data export and deletion.
  Admin panel at `/admin` (make an admin: `pnpm tsx scripts/admin.ts you@example.com`).
- `scripts/e2e/site.cjs` walks the whole site in a browser on a throwaway database, in English or with `SPEAK=uk` in Ukrainian; `AXE=<axe.min.js>` adds accessibility rules.
- Design rules: "Knock where the light is on" ("Стукай туди, де світиться"). Every window is one real vacancy, and its light says whether it is worth knocking. Djinni shows how readily recruiters answer: people and lamps = actively, curtains = not everyone, dark = rarely. Other boards don't, so there the light is freshness: up to 14 days lit, up to 45 curtains, older dark. Blinds = no data (the two laws are `replyLevel` and `lightBy`; `components/street-art.ts`, plain canvas; `ReplyMark` is the same law in three tiny windows). The first page is a walk: night street, intercom (check by link), stairwell, desk, keys (prices), notice board (FAQ), roof at dawn. The reader is always seen from behind; the ginger cat is called Offer (Офер) (`components/scene.tsx`). Each house carries the name of its field in big letters; the reader's own field (chosen on the street and kept in the `air_field` cookie, or read from their profile) keeps its light while the others step back, and on the next visit it stands on the first screen. Jobs are sorted into houses by title first (`packages/core/src/profile/field.ts`). The street belongs to the country the reader works from (or the whole world), its houses to no city in particular. It snows from December to February where winter is white. Jokes are about closed doors in general, never about a named company. Prices, terms and errors stay plain. No invented numbers, samples are labelled.
- "My people" (`/app/people`, `packages/core/src/path/people.ts`, `packages/db/src/acquaintances.ts`): who the person knows and where they work, matched with jobs, and a ready request. People are typed in by hand: LinkedIn took companies out of its contacts export in December 2026. Names never go to a model or to anybody else.
- Open results (`/results`, `packages/db/src/results.ts`) count themselves from everybody's plans, bad news too, and show numbers only from 20 finished plans. A job also says how the company answered our own people, from 5 people on. The comparison on the first page (`components/compare.tsx`) quotes other services' prices: check the sources before changing it, and at least every few months.
- Fonts, all self-hosted under OFL: Dela Gothic One for signs, Fixel for everything one reads or uses, Neucha for handwritten notes. In Dela Gothic a "3" looks like "З", so headings that start with a number stay in Fixel. There is no ʼ glyph, so the UI writes ’.
- `apps/worker`: pg-boss jobs, background CV parsing, tasks started from the admin panel. DOU runs only with `DOU_ENABLED=1` (its terms forbid automated collection without consent).
- Model access: `ANTHROPIC_API_KEY`, or a Claude subscription token in `CLAUDE_CODE_OAUTH_TOKEN` (Claude Code CLI) while testing.
  Without either, uploaded CVs wait for a hand extraction: `pnpm tsx scripts/concierge/pending.ts`.
- Tests need Postgres at `TEST_DATABASE_URL` (default `postgres://postgres:postgres@localhost:5432/postgres`).

## Languages and countries

- English is the source. Code says `t("Open jobs")`, `t("{n, plural, one{# job} other{# jobs}}", { n })`, and `msg("...")` for lists outside functions.
  A language is one file, `packages/core/src/i18n/<code>.ts`. To add one: copy `uk.ts`, translate the right-hand side, add a line to `LOCALES` and
  `CATALOGUES`, and `components/speak-<code>.tsx`. `pnpm tsx scripts/i18n.ts <code>` lists what is missing, and a test fails while anything is.
- Country, clock and currency belong to the person, not to the language: `apps/web/lib/i18n.ts` (`here()`), `packages/core/src/geo.ts`, `packages/core/src/prices.ts`.
- Readers in the US and Canada get American English from the same texts ("resume", "January 2"): the word list is in `packages/core/src/i18n/t.ts`.
- Jobs: open feeds of the companies listed in `packages/core/src/ingest/boards.ts` (add a line to add a company), Djinni, and job sites with open feeds (`feeds.ts`). Where a job is open to is read from
  its locations, so a person sees jobs they may really take: their country, their region, or the whole world. Hybrid and office jobs also have to be in their city if they named one, and a job written in German
  (or asking for a "German speaker") goes to those who work in German: `packages/core/src/profile/speech.ts`.

## Sprints 3-6 (what is in the box)

- Learning from "Подаюсь / Не те" with reasons; Jooble partner API as a second source (`JOOBLE_API_KEY`).
- Application drafts from confirmed facts only (Claude with the ledger guard, or a fact-quoting template), tracker,
  follow-up reminders in Telegram, silent applications marked ghosted at 21 days.
- Subscription behind `PAYWALL=1`, hryvnias through WayForPay for Ukraine and dollars through Paddle for everybody else (prices in `packages/core/src/prices.ts`): report, vacancies, tracker and three letters are free for good; 399 ₴ a month
  (renews itself, one tap stops it, a letter comes three days before) or 899 ₴ for three months in one payment; $19 and $45 in dollars. Full refund within
  14 days of the first payment, and on three months the unused part when a job is found. Refunds are asked for with a button and sent from `/admin/payments`.
- Weekly coach on Mondays: the funnel leak and three experiments.
- Data export (`/api/me/export`), full deletion, privacy page. Deployment: see `DEPLOY.md`.

## The way to a job and the guarantee

- `/app/path`: why a job is needed, the direction, a goal and one step for every week, a date. Logic without I/O is in `packages/core/src/path`, weeks and counting in `packages/db/src/journey.ts`. Weeks are opened when the page is read, nothing runs in the background.
- Neighbouring occupations (`directions.ts`) come from real postings: how much of what they ask for the person already has, compared with their own occupation.
- The deep read (`packages/core/src/path/analysis.ts`): the worker gives Claude the confirmed facts, the answers, the measured market and the best jobs, and gets back what gets in the way, where to go and which steps come first. `guardAnalysis` drops numbers, skills and directions that are not in the input. Without a model the page keeps its rule-based advice. After changing the prompt or the model run `npx tsx scripts/analyse.ts uk` (`--prompt` only prints what would be sent).
- "A job by the date, or your money back" is behind `GUARANTEE=1`, see DEPLOY.md, "Guarantee". Never shown in Ukraine without `GUARANTEE_UA=1`.
