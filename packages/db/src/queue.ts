import type { CvExtraction, Workplace } from "@air/core";
import { SPEECHES, postingLanguage, toProfile } from "@air/core";
import type { Sql } from "./client.js";
import { letters, mailOn, queueMail, seller } from "./mail.js";
import { voiceOf, waysOf } from "./people.js";
import { loadProfile, saveProfile, setCvExtraction } from "./profiles.js";

export const MAX_CV_ATTEMPTS = 3;
export type TaskKind = "crawl_djinni" | "enrich_djinni" | "crawl_jooble" | "crawl_boards" | "crawl_feeds";

/** Takes the oldest CV waiting to be parsed (a failed one after a pause). Safe with several workers. */
export async function claimCv(sql: Sql, now = new Date()): Promise<{ id: string; userId: string; text: string; attempts: number } | undefined> {
  const [r] = await sql<{ id: string; user_id: string; text: string; attempts: number }[]>`
    update cv_uploads set status = 'processing', attempts = attempts + 1, tried_at = ${now}, error = null
    where id = (select id from cv_uploads where status = 'parsed' and text is not null
      and (tried_at is null or tried_at <= ${now}::timestamptz - attempts * interval '1 minute') order by created_at limit 1 for update skip locked)
    returning id, user_id, text, attempts`;
  return r && { id: r.id, userId: r.user_id, text: r.text, attempts: r.attempts };
}

/** On worker start: CVs a stopped worker left half-way go back to the queue. */
export async function requeueStuckCvs(sql: Sql): Promise<number> {
  return (await sql`update cv_uploads set status = 'parsed', tried_at = null where status = 'processing'`).count;
}

/** A failed try goes back to the queue until the attempts run out; then a person looks at it. */
export async function cvFailed(sql: Sql, id: string, attempts: number, error: string): Promise<void> {
  const status = attempts >= MAX_CV_ATTEMPTS ? "failed" : "parsed";
  await sql`update cv_uploads set status = ${status}, error = ${error.slice(0, 500)} where id = ${id}`;
}

export async function retryCv(sql: Sql, id: string): Promise<boolean> {
  return (await sql`update cv_uploads set status = 'parsed', attempts = 0, tried_at = null, error = null where id = ${id} and status in ('failed','parsed') and text is not null`).count === 1;
}

/**
 * Turns an extraction into the person's profile. Search preferences they already set
 * stay, and facts they confirmed before stay confirmed when the text is the same.
 * Does nothing when a newer upload exists: the latest CV wins.
 */
export async function applyExtraction(sql: Sql, uploadId: string, x: CvExtraction): Promise<{ facts: number; skills: number } | undefined> {
  const [u] = await sql<{ user_id: string; text: string | null; newer: boolean }[]>`select c.user_id, c.text,
    exists (select 1 from cv_uploads n where n.user_id = c.user_id and n.created_at > c.created_at and n.status in ('extracted','confirmed')) as newer
    from cv_uploads c where c.id = ${uploadId}`;
  if (!u) return undefined;
  await setCvExtraction(sql, uploadId, x);
  if (u.newer) return undefined;
  const prev = await loadProfile(sql, u.user_id);
  // The search form can be filled in while the CV is still being read: those answers count too.
  const had = !!prev && (prev.facts.length > 0 || prev.targetRoles.length > 0);
  const { country, locale } = await waysOf(sql, u.user_id);
  const next = toProfile(u.user_id, x, had
    ? { workplaces: prev!.workplaces, workAuthorization: prev!.workAuthorization, salaryFloor: prev!.salaryFloor }
    // The country the person named or came from, until they say where they may work.
    : { workplaces: ["remote", "hybrid"] as Workplace[], workAuthorization: country ? [country] : [] });
  // The CV itself is proof of one language, and the site they read us in of another.
  const speaks = [postingLanguage(u.text ?? ""), locale].filter((l): l is string => !!l && SPEECHES.includes(l));
  if (next.languages || speaks.length) next.languages = [...new Set([...(next.languages ?? []), ...speaks])];
  if (had) {
    next.languages = prev!.languages ?? next.languages;
    if (prev!.targetRoles.length) next.targetRoles = prev!.targetRoles;
    // An emptied city means "I can move", and a new CV does not change that.
    if (prev!.locations.length || prev!.facts.length) next.locations = prev!.locations;
    next.seniority = prev!.seniority ?? next.seniority;
    next.englishLevel = prev!.englishLevel ?? next.englishLevel;
    const confirmed = new Set(prev!.facts.filter((f) => f.confirmed).map((f) => f.text));
    next.facts = next.facts.map((f) => ({ ...f, confirmed: confirmed.has(f.text) }));
    // What the person added or corrected by hand is not in the new file: keep it.
    const own = prev!.facts.filter((f) => f.evidence.some((e) => e.type === "user_answer") && !next.facts.some((n) => n.text === f.text));
    // A corrected fact replaces the one read again from the same line.
    const lines = new Set(own.flatMap((f) => f.evidence.filter((e) => e.type === "cv").map((e) => e.ref)));
    const gone = new Set(next.facts.filter((f) => f.evidence.some((e) => lines.has(e.ref))).map((f) => f.id));
    next.facts = [...next.facts.filter((f) => !gone.has(f.id)), ...own];
    for (const s of next.skills) s.proof = s.proof.filter((id) => !gone.has(id));
    for (const f of own) for (const s of prev!.skills.filter((s) => s.proof.includes(f.id))) {
      const same = next.skills.find((n) => n.key === s.key);
      if (same) same.proof.push(f.id); else next.skills.push({ ...s, proof: [f.id] });
    }
  }
  const p = await saveProfile(sql, next, { cvUploadId: uploadId });
  if (mailOn() && p.facts.length && !p.facts.some((f) => f.confirmed)) {
    const [a] = await sql<{ email: string | null }[]>`select email from auth.users where id = ${u.user_id}`;
    // Ten minutes later, and only if the facts are still waiting: most people stay on the page.
    if (a?.email) await queueMail(sql, { userId: u.user_id, to: a.email, kind: "cv_ready", onceKey: `cv:${uploadId}`, delayMinutes: 10, ...letters.cvReady(await voiceOf(sql, u.user_id), { app: process.env.APP_URL ?? "", facts: p.facts.length, seller: seller() }) });
  }
  return { facts: p.facts.length, skills: p.skills.length };
}

export async function requestTask(sql: Sql, kind: TaskKind): Promise<boolean> {
  const r = await sql`insert into worker_tasks (kind) select ${kind}
    where not exists (select 1 from worker_tasks where kind = ${kind} and taken_at is null)`;
  return r.count === 1;
}

export async function takeTasks(sql: Sql): Promise<TaskKind[]> {
  const rows = await sql<{ kind: TaskKind }[]>`update worker_tasks set taken_at = now() where taken_at is null returning kind`;
  return rows.map((r) => r.kind);
}

export async function setStatusKey(sql: Sql, key: string, value: Record<string, unknown> = {}): Promise<void> {
  await sql`insert into system_status (key, value, at) values (${key}, ${sql.json(value as never)}, now())
    on conflict (key) do update set value = excluded.value, at = excluded.at`;
}
