import { type BoardSource, type Job, type JobSignals, BOARDS, ghostScore, keepAsks, normalise, postingLanguage, jobAsks, languageAsked } from "@air/core";
import type { Sql } from "./client.js";

/** Same company + title, whatever board or id it came under. */
export const dedupeKey = (j: Pick<Job, "company" | "title">) =>
  `${normalise(j.company).replace(/\W/g, "")}|${normalise(j.title).replace(/\W/g, "")}`;

export interface SaveResult {
  seen: number;
  inserted: number;
  reposts: number;
  snapshots: number;
}

const ts = (s: string | undefined) => (s ? new Date(s) : null);

/**
 * Upserts crawled jobs. New ids get first_seen_at = now; known ids get their
 * signals and last_seen_at refreshed (and are reopened if we had closed them).
 * A new id whose company+title is already open under another id is a repost.
 * Views/applications stats are kept as a snapshot row per crawl.
 */
export async function saveJobs(sql: Sql, jobs: Job[], now = new Date()): Promise<SaveResult> {
  const res: SaveResult = { seen: jobs.length, inserted: 0, reposts: 0, snapshots: 0 };
  if (!jobs.length) return res;
  await sql.begin(async (tx) => {
    const ids = jobs.map((j) => j.id);
    const known = new Set((await tx<{ id: string }[]>`select id from jobs where id = any(${ids})`).map((r) => r.id));
    const keys = [...new Set(jobs.map(dedupeKey))];
    const prior = new Map<string, { id: string; n: number }>();
    for (const r of await tx<{ dedupe_key: string; id: string; n: number }[]>`
      select dedupe_key, min(id) as id, count(*)::int as n from jobs
      where dedupe_key = any(${keys}) and not (id = any(${ids})) group by dedupe_key`) prior.set(r.dedupe_key, { id: r.id, n: r.n });

    for (const j of jobs) {
      const key = dedupeKey(j);
      const repost = !known.has(j.id) ? prior.get(key) : undefined;
      if (repost) res.reposts++;
      const g = ghostScore(j, { now, repostCount: repost?.n ?? 0 });
      const { required, nice } = jobAsks(j);
      const signals: JobSignals = { ...j.signals, language: languageAsked(j.title) ?? postingLanguage(j.description) };
      const row = {
        id: j.id, source: j.source, board: j.board, external_id: j.externalId,
        company: j.company, title: j.title, url: j.url, apply_url: j.applyUrl ?? null,
        locations: j.locations, workplace: j.workplace, department: j.department ?? null,
        employment_type: j.employmentType ?? null,
        // "$17,888 – $268,000" is a slip of the keyboard, not a range.
        salary_min: j.source !== "djinni" && (j.salary?.max ?? 0) > 6 * (j.salary?.min ?? 0) ? null : j.salary?.min ?? null, salary_max: j.salary?.max ?? null, salary_currency: j.salary?.currency ?? null,
        description: j.description, required_skills: required, nice_skills: nice,
        published_at: ts(j.publishedAt), updated_at: ts(j.updatedAt),
        ghost_score: g.score, ghost_signals: sql.json(g.signals as never),
        signals: sql.json(signals as never), dedupe_key: key, repost_of: repost?.id ?? null,
        first_seen_at: now, last_seen_at: now,
      };
      // Keep a published_at we got from a detail page when the list page has none.
      await tx`
        insert into jobs ${tx(row)}
        on conflict (id) do update set
          company = excluded.company, title = excluded.title, url = excluded.url,
          locations = excluded.locations, workplace = excluded.workplace,
          salary_min = excluded.salary_min, salary_max = excluded.salary_max, salary_currency = excluded.salary_currency,
          description = excluded.description, required_skills = excluded.required_skills, nice_skills = excluded.nice_skills,
          published_at = coalesce(jobs.published_at, excluded.published_at),
          updated_at = coalesce(excluded.updated_at, jobs.updated_at),
          signals = jobs.signals || excluded.signals,
          ghost_score = excluded.ghost_score, ghost_signals = excluded.ghost_signals,
          dedupe_key = excluded.dedupe_key, last_seen_at = excluded.last_seen_at, closed_at = null`;
      if (!known.has(j.id)) res.inserted++;

      if (signals.views30d != null || signals.applications30d != null || signals.responseActivity) {
        await tx`
          insert into job_snapshots ${tx({
            job_id: j.id, at: now,
            views_30d: signals.views30d ?? null, applications_30d: signals.applications30d ?? null,
            views_total: signals.viewsTotal ?? null, applications_total: signals.applicationsTotal ?? null,
            response_activity: signals.responseActivity ?? null, last_responded_at: ts(signals.lastRespondedAt),
          })} on conflict do nothing`;
        res.snapshots++;
      }
    }
  });
  return res;
}

/** Search boards cap at N pages, so a job missing from one run isn't gone: close after `days` unseen. */
export async function closeStale(sql: Sql, source: string, days: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  const r = await sql`update jobs set closed_at = ${now} where source = ${source} and closed_at is null and last_seen_at < ${cutoff}`;
  return r.count;
}

/** Takes down the jobs whose site named a last day, once it has passed. */
export async function closeExpired(sql: Sql, source: string, now = new Date()): Promise<number> {
  return (await sql`update jobs set closed_at = ${now} where source = ${source} and closed_at is null and (signals->>'expiresAt')::timestamptz <= ${now}`).count;
}

/** A company board lists everything it has, so what is not on it any more is closed. */
export async function closeMissing(sql: Sql, source: string, board: string, ids: string[], now = new Date()): Promise<number> {
  return (await sql`update jobs set closed_at = ${now} where source = ${source} and board = ${board} and closed_at is null and not (id = any(${ids}))`).count;
}

export interface Board { source: BoardSource; board: string; company: string | null }
/** Our starting list of companies. Boards an admin has switched off stay off. */
export async function seedBoards(sql: Sql): Promise<number> {
  return (await sql`insert into boards ${sql(BOARDS.map((b) => ({ source: b.source, board: b.board, company: b.company ?? null })))} on conflict do nothing`).count;
}
export async function activeBoards(sql: Sql): Promise<Board[]> { return sql<Board[]>`select source, board, company from boards where active and source in ('greenhouse','lever','ashby') order by source, board`; }
export async function boardDone(sql: Sql, b: Pick<Board, "source" | "board">, error: string | null): Promise<void> {
  await sql`update boards set last_error = ${error}, last_ok_at = case when ${error}::text is null then now() else last_ok_at end where source = ${b.source} and board = ${b.board}`;
}

/** Open Djinni jobs we still lack detail stats for, newest first. */
export async function jobsNeedingDetails(sql: Sql, limit: number, staleHours = 24, now = new Date()): Promise<{ id: string; url: string }[]> {
  const cutoff = new Date(now.getTime() - staleHours * 3_600_000);
  return sql<{ id: string; url: string }[]>`
    select j.id, j.url from jobs j
    where j.source = 'djinni' and j.closed_at is null
      and not exists (select 1 from job_snapshots s where s.job_id = j.id and s.at > ${cutoff})
    order by j.last_seen_at desc, j.first_seen_at desc
    limit ${limit}`;
}

interface JobRow {
  id: string; source: Job["source"]; board: string; external_id: string; company: string; title: string;
  url: string; apply_url: string | null; locations: string[]; workplace: Job["workplace"];
  department: string | null; employment_type: string | null;
  salary_min: number | null; salary_max: number | null; salary_currency: string | null;
  description: string; published_at: Date | null; updated_at: Date | null;
  first_seen_at: Date; last_seen_at: Date; signals: JobSignals; required_skills: string[]; nice_skills: string[];
}

export function rowToJob(r: JobRow): Job {
  const iso = (d: Date | null) => (d ? d.toISOString() : undefined);
  return keepAsks({
    id: r.id, source: r.source, board: r.board, externalId: r.external_id, company: r.company, title: r.title,
    url: r.url, applyUrl: r.apply_url ?? undefined, locations: r.locations, workplace: r.workplace,
    department: r.department ?? undefined, employmentType: r.employment_type ?? undefined,
    salary: r.salary_min != null || r.salary_max != null
      ? { min: r.salary_min ?? undefined, max: r.salary_max ?? undefined, currency: r.salary_currency ?? undefined, period: "year" }
      : undefined,
    description: r.description, publishedAt: iso(r.published_at), updatedAt: iso(r.updated_at),
    firstSeenAt: iso(r.first_seen_at), lastSeenAt: iso(r.last_seen_at), signals: r.signals,
  }, { required: r.required_skills, nice: r.nice_skills });
}

/** Open jobs seen within `days`, one per company+title: Djinni shows replies, a company's own page is first-hand, job sites that retell come last. */
export async function openJobs(sql: Sql, opts: { days?: number; now?: Date } = {}): Promise<Job[]> {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - (opts.days ?? 30) * 86_400_000);
  const rows = await sql<JobRow[]>`
    select distinct on (dedupe_key) * from jobs
    where closed_at is null and last_seen_at >= ${since}
    order by dedupe_key, (source = 'djinni') desc, (source in ('greenhouse','lever','ashby')) desc, last_seen_at desc`;
  return rows.map(rowToJob);
}

export async function startRun(sql: Sql, source: string, board: string): Promise<number> {
  const [r] = await sql<{ id: number }[]>`insert into crawl_runs (source, board) values (${source}, ${board}) returning id`;
  return r!.id;
}

export async function finishRun(sql: Sql, id: number, r: Partial<SaveResult> & { closed?: number; error?: string }): Promise<void> {
  await sql`update crawl_runs set finished_at = now(), seen = ${r.seen ?? 0}, inserted = ${r.inserted ?? 0},
    closed = ${r.closed ?? 0}, error = ${r.error ?? null} where id = ${id}`;
}

export async function activeQueries(sql: Sql, source: "djinni" | "dou" | "jooble"): Promise<{ query: string; pages: number }[]> {
  return sql<{ query: string; pages: number }[]>`select query, pages from crawl_queries where source = ${source} and active order by query`;
}

/** Merges a Djinni job page's stats into the job and records a snapshot. */
export async function saveDetail(
  sql: Sql, id: string, d: Partial<JobSignals> & { publishedAt?: string }, now = new Date(),
): Promise<void> {
  const { publishedAt, ...sig } = d;
  await sql.begin(async (tx) => {
    await tx`update jobs set signals = signals || ${tx.json(sig as never)},
      published_at = coalesce(${ts(publishedAt)}, published_at) where id = ${id}`;
    await tx`insert into job_snapshots ${tx({
      job_id: id, at: now,
      views_30d: sig.views30d ?? null, applications_30d: sig.applications30d ?? null,
      views_total: sig.viewsTotal ?? null, applications_total: sig.applicationsTotal ?? null,
      response_activity: sig.responseActivity ?? null, last_responded_at: ts(sig.lastRespondedAt),
    })} on conflict do nothing`;
  });
}
