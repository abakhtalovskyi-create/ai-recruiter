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
| `scripts/diagnose.ts` | Runs the diagnostic live against real boards | M2 |

Everything is deterministic code; LLM steps (CV parsing, tailoring, coaching) plug in on top and must pass `checkLines()`.

## Run

```sh
pnpm install
pnpm test          # 17 tests on recorded API-shaped fixtures
pnpm typecheck
pnpm tsx scripts/diagnose.ts scripts/boards.json scripts/sample-profile.json   # needs network access to the three ATS APIs
```

## Rules this code keeps

- Only public, documented, key-less board APIs. No LinkedIn scraping, no submitting on anyone's behalf: the person clicks Submit.
- No invented facts or numbers in anything sent to an employer.
- Market numbers come only from postings we actually crawled; no salary figure from fewer than 5 postings.
