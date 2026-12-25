# AI recruiter for digital roles

A candidate-loyal job-search agent: it finds real, open roles that fit, writes applications only from facts the person can prove, and coaches them week by week to an offer. Plan and spec: "AI-рекрутер для діджитал-фахівців: план і ТЗ".

## What is here (week 1 of the roadmap)

| Path | What it does | Spec module |
|---|---|---|
| `packages/core/src/ingest` | Read-only adapters for the public Greenhouse, Lever and Ashby job-board APIs, normalised to one `Job` shape; `crawl()` with bounded concurrency where one failing board never stops the rest | M3 |
| `packages/core/src/profile/skills.ts` | Dictionary of canonical digital skills; required vs nice-to-have split | M1, M3 |
| `packages/core/src/profile/ledger.ts` | Fact-ledger guard: blocks CV lines that cite nothing, cite unconfirmed facts, or add numbers or skills the person never stated | M4 |
| `packages/core/src/score/ghost.ts` | Explainable ghost-job risk (age, reposts, talent-pool wording, missing salary where the law requires it) | M3 |
| `packages/core/src/score/match.ts` | Hard filters (role, format, work authorisation, level, salary floor) plus a 0–100 fit score with matched, missing and unproven skills | M3 |
| `packages/core/src/score/diagnostic.ts` | The free diagnostic: eligible and strong jobs in the last 30 days, ghost share, salary quartiles (only from 5+ real salaries), top skill gaps | M2 |
| `packages/db/migrations` | Postgres 16 + pgvector schema with row-level security on every user table | data model |
| `packages/core/src/ingest/djinni.ts` | Djinni: list pages (schema.org JSON-LD) plus job pages for publish date, views, applications and recruiter response activity | M3 |
| `packages/core/src/ingest/dou.ts` | DOU vacancy RSS per category (research only until DOU agrees: its terms forbid automated collection) | M3 |
| `scripts/ua/` | Ukrainian market test: `run.ts` crawls, `enrich.ts` fills job-page stats, `report.ts` re-runs the diagnostic on saved jobs | M2 |
| `scripts/diagnose.ts` | Runs the diagnostic live against US ATS boards | M2 |

Everything is deterministic code; LLM steps (CV parsing, tailoring, coaching) plug in on top and must pass `checkLines()`.

## Run

```sh
pnpm install
pnpm test          # 26 tests on recorded API-shaped fixtures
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
