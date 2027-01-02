import { createHash } from "node:crypto";
import { type Analysis, type Need, type ProofProfile, analysisBasis } from "@air/core";
import type { Sql } from "./client.js";

const DAY = 86_400_000;
export const MAX_ANALYSIS_ATTEMPTS = 3;
/** Every read costs money: a changed person may ask again the next day, an unchanged one in four weeks. */
export const ANALYSIS_REST = { changed: 1, same: 28 } as const;

export interface AnalysisState {
  /** The last finished read. It stays on the page while a new one is being made. */
  done: { analysis: Analysis; at: Date; stale: boolean } | null;
  open: { since: Date } | null;
  failed: boolean;
  /** Since when a new one may be asked for. */
  again: Date | null;
}
const hash = (p: ProofProfile, n: Need) => createHash("sha256").update(analysisBasis(p, n)).digest("hex").slice(0, 32);

export async function analysisOf(sql: Sql, p: ProofProfile, need: Need): Promise<AnalysisState> {
  const rows = await sql`select status, basis, result, created_at, done_at from analyses where user_id = ${p.userId} order by created_at desc limit 20`;
  const open = rows.find((r) => r.status === "waiting" || r.status === "busy"), done = rows.find((r) => r.status === "done"), stale = !!done && done.basis !== hash(p, need);
  return {
    done: done ? { analysis: done.result, at: done.done_at, stale } : null,
    open: open ? { since: open.created_at } : null,
    failed: rows[0]?.status === "failed",
    again: rows[0] ? new Date(+rows[0].created_at + (rows[0].status === "done" && !stale ? ANALYSIS_REST.same : ANALYSIS_REST.changed) * DAY) : null,
  };
}

/** Puts the person in the queue. The first read is asked for by the page itself, the next ones by the person and not too often. */
export async function askAnalysis(sql: Sql, p: ProofProfile, need: Need, o: { first?: boolean; now?: Date } = {}): Promise<boolean> {
  const now = o.now ?? new Date(), s = await analysisOf(sql, p, need);
  if (s.open || (o.first ? s.again : s.again && s.again > now)) return false;
  return (await sql`insert into analyses (user_id, basis, created_at) values (${p.userId}, ${hash(p, need)}, ${now}) on conflict do nothing`).count === 1;
}

/** Takes the oldest one waiting (a failed try after a pause). Safe with several workers. */
export async function claimAnalysis(sql: Sql, now = new Date()): Promise<{ id: string; userId: string; attempts: number } | undefined> {
  const [r] = await sql<{ id: string; user_id: string; attempts: number }[]>`
    update analyses set status = 'busy', attempts = attempts + 1, tried_at = ${now}, error = null
    where id = (select id from analyses where status = 'waiting' and (tried_at is null or tried_at <= ${now}::timestamptz - attempts * interval '1 minute')
      order by created_at limit 1 for update skip locked) returning id, user_id, attempts`;
  return r && { id: r.id, userId: r.user_id, attempts: r.attempts };
}
export async function requeueStuckAnalyses(sql: Sql): Promise<number> {
  return (await sql`update analyses set status = 'waiting', tried_at = null where status = 'busy'`).count;
}
export async function analysisDone(sql: Sql, id: string, a: Analysis, now = new Date()): Promise<void> {
  await sql`update analyses set status = 'done', result = ${sql.json(a as never)}, done_at = ${now}, error = null where id = ${id}`;
}
export async function analysisFailed(sql: Sql, id: string, attempts: number, error: string, final = false): Promise<void> {
  await sql`update analyses set status = ${final || attempts >= MAX_ANALYSIS_ATTEMPTS ? "failed" : "waiting"}, error = ${error.slice(0, 500)} where id = ${id}`;
}
/** For the admin page: the state only. What Claude wrote about a person is for that person. */
export async function lastAnalysis(sql: Sql, userId: string): Promise<{ id: string; status: string; at: Date; error: string | null } | null> {
  const [r] = await sql`select id, status, coalesce(done_at, tried_at, created_at) as at, error from analyses where user_id = ${userId} order by created_at desc limit 1`;
  return r ? { id: r.id, status: r.status, at: r.at, error: r.error } : null;
}
export async function retryAnalysis(sql: Sql, userId: string): Promise<boolean> {
  return (await sql`update analyses set status = 'waiting', attempts = 0, tried_at = null, error = null where status = 'failed'
    and id = (select id from analyses where user_id = ${userId} order by created_at desc limit 1)`).count === 1;
}
/** The order of steps advised to this person; empty until there is a read. */
export async function advisedSteps(sql: Sql, userId: string): Promise<Analysis["steps"]> {
  const [r] = await sql<{ steps: Analysis["steps"] }[]>`select result->'steps' as steps from analyses where user_id = ${userId} and status = 'done' order by done_at desc limit 1`;
  return r?.steps ?? [];
}
