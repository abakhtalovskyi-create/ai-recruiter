import { type Draft, draftText } from "@air/core";
import type { Sql } from "./client.js";

export type AppStatus = "draft" | "submitted" | "viewed" | "screen" | "interview" | "final" | "offer" | "rejected" | "ghosted" | "withdrawn";
export const OPEN_STATUSES: AppStatus[] = ["submitted", "viewed", "screen", "interview", "final"];

/** `free`: written on the free allowance. One vacancy counts once, however many times it is rewritten. */
export async function saveDraft(sql: Sql, userId: string, jobId: string, d: Draft, free = false): Promise<void> {
  await sql`insert into drafts (user_id, job_id, draft, free) values (${userId}, ${jobId}, ${sql.json(d as never)}, ${free})
    on conflict (user_id, job_id) do update set draft = excluded.draft, created_at = now(), free = drafts.free or excluded.free`;
}

export async function loadDraft(sql: Sql, userId: string, jobId: string): Promise<Draft | undefined> {
  const [r] = await sql<{ draft: Draft }[]>`select draft from drafts where user_id = ${userId} and job_id = ${jobId}`;
  return r?.draft;
}

/** The person's own wording of the message. Empty text goes back to the generated one. */
export async function editDraft(sql: Sql, userId: string, jobId: string, text: string): Promise<boolean> {
  const t = text.trim().slice(0, 8000);
  return (await sql`update drafts set draft = ${t ? sql`jsonb_set(draft, '{edited}', to_jsonb(${t}::text))` : sql`draft - 'edited'`}
    where user_id = ${userId} and job_id = ${jobId}`).count === 1;
}

const DAY = 86_400_000;

/**
 * The user says they applied. Records what was sent (from the draft) and schedules
 * a follow-up reminder in 7 days. Idempotent per job.
 */
export async function markApplied(sql: Sql, userId: string, jobId: string, channel: "djinni" | "jooble" | "manual", now = new Date()): Promise<string> {
  const d = await loadDraft(sql, userId, jobId);
  const [r] = await sql<{ id: string }[]>`
    insert into applications (user_id, job_id, channel, cv_version, cover_letter, submitted_at, status, status_changed_at, remind_at)
    values (${userId}, ${jobId}, ${channel}, ${sql.json((d?.cvLines ?? []) as never)}, ${d ? sql.json((d.edited ? [{ text: draftText(d), factIds: [] }] : d.message) as never) : null},
      ${now}, 'submitted', ${now}, ${new Date(now.getTime() + 7 * DAY)})
    on conflict (user_id, job_id) do update set status = case when applications.status = 'draft' then 'submitted' else applications.status end,
      submitted_at = coalesce(applications.submitted_at, excluded.submitted_at)
    returning id`;
  await sql`insert into application_events (application_id, kind, payload) values (${r!.id}, 'status_change', ${sql.json({ to: "submitted" })})`;
  await sql`update matches set decision = 'apply' where user_id = ${userId} and job_id = ${jobId}`;
  return r!.id;
}

/** Status change from the tracker. Interviews etc. push the reminder out; final states clear it. */
export async function setStatus(sql: Sql, userId: string, appId: string, status: AppStatus, now = new Date()): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(appId)) return false;
  const final = ["offer", "rejected", "ghosted", "withdrawn"].includes(status);
  const remind = final ? null : new Date(now.getTime() + (status === "submitted" ? 7 : 3) * DAY);
  const r = await sql`update applications set status = ${status}, status_changed_at = ${now}, remind_at = ${remind}
    where id = ${appId} and user_id = ${userId}`;
  if (r.count) await sql`insert into application_events (application_id, kind, payload) values (${appId}, 'status_change', ${sql.json({ to: status })})`;
  return r.count === 1;
}

export interface StatusBefore { status: AppStatus; statusChangedAt: string; remindAt: string | null }

/** Takes a status change back, with the day count it had before. */
export async function restoreStatus(sql: Sql, userId: string, appId: string, b: StatusBefore): Promise<boolean> {
  const at = new Date(b.statusChangedAt), remind = b.remindAt ? new Date(b.remindAt) : null;
  if (!/^[0-9a-f-]{36}$/i.test(appId) || Number.isNaN(+at) || at > new Date() || (remind && Number.isNaN(+remind))) return false;
  const r = await sql`update applications set status = ${b.status}, status_changed_at = ${at}, remind_at = ${remind} where id = ${appId} and user_id = ${userId}`;
  if (r.count) await sql`insert into application_events (application_id, kind, payload) values (${appId}, 'status_change', ${sql.json({ to: b.status, undo: true })})`;
  return r.count === 1;
}

/** The person wrote to the recruiter again: remind in another week. */
export async function followedUp(sql: Sql, userId: string, appId: string, now = new Date()): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(appId)) return false;
  return (await sql`update applications set remind_at = ${new Date(now.getTime() + 7 * DAY)} where id = ${appId} and user_id = ${userId} and status = any(${OPEN_STATUSES})`).count === 1;
}

/** Removes an application marked as sent by mistake. */
export async function unapply(sql: Sql, userId: string, jobId: string): Promise<void> {
  await sql`delete from applications where user_id = ${userId} and job_id = ${jobId} and status = 'submitted'`;
  await sql`update matches set decision = null where user_id = ${userId} and job_id = ${jobId} and decision = 'apply'`;
}

/** Applications sent since Monday, Kyiv time. */
export async function sentThisWeek(sql: Sql, userId: string): Promise<number> {
  const [r] = await sql<{ n: number }[]>`select count(*)::int as n from applications where user_id = ${userId}
    and submitted_at >= date_trunc('week', now() at time zone 'Europe/Kyiv') at time zone 'Europe/Kyiv'`;
  return r!.n;
}

export interface AppRow {
  id: string; jobId: string; title: string; company: string; url: string; status: AppStatus;
  submittedAt: Date | null; statusChangedAt: Date; remindAt: Date | null; notes: string | null;
}

export async function listApplications(sql: Sql, userId: string): Promise<AppRow[]> {
  const rows = await sql`select a.id, a.job_id, j.title, j.company, j.url, a.status, a.submitted_at, a.status_changed_at, a.remind_at, a.notes
    from applications a join jobs j on j.id = a.job_id where a.user_id = ${userId} order by a.status_changed_at desc`;
  return rows.map((r) => ({ id: r.id, jobId: r.job_id, title: r.title, company: r.company, url: r.url, status: r.status,
    submittedAt: r.submitted_at, statusChangedAt: r.status_changed_at, remindAt: r.remind_at, notes: r.notes }));
}

export async function setNotes(sql: Sql, userId: string, appId: string, notes: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(appId)) return;
  await sql`update applications set notes = ${notes.trim().slice(0, 4000) || null} where id = ${appId} and user_id = ${userId}`;
}

/** Applications whose reminder is due, with the chat to nudge. Marks them as reminded (next in 7 days). */
export async function dueReminders(sql: Sql, now = new Date()): Promise<{ appId: string; userId: string; chatId: number; title: string; company: string; status: AppStatus; days: number }[]> {
  const rows = await sql`
    update applications a set remind_at = ${new Date(now.getTime() + 7 * DAY)}
    from profiles p, jobs j
    where a.remind_at <= ${now} and p.user_id = a.user_id and p.telegram_chat_id is not null and j.id = a.job_id
      and a.status = any(${OPEN_STATUSES})
    returning a.id, a.user_id, p.telegram_chat_id, j.title, j.company, a.status, a.status_changed_at`;
  return rows.map((r) => ({ appId: r.id, userId: r.user_id, chatId: Number(r.telegram_chat_id), title: r.title, company: r.company,
    status: r.status, days: Math.floor((now.getTime() - new Date(r.status_changed_at).getTime()) / DAY) }));
}

/** No answer for 21+ days after applying: call it ghosted, so the funnel stays honest. */
export async function markGhosted(sql: Sql, now = new Date()): Promise<number> {
  const r = await sql`update applications set status = 'ghosted', remind_at = null, status_changed_at = ${now}
    where status = 'submitted' and status_changed_at < ${new Date(now.getTime() - 21 * DAY)}`;
  return r.count;
}

export interface Funnel { applied: number; answered: number; interviews: number; offers: number; rejected: number; ghosted: number }

/** Applications in [from, to), by how far they got. */
export async function funnel(sql: Sql, userId: string, from: Date, to: Date): Promise<Funnel> {
  const [r] = await sql`select
      count(*)::int as applied,
      count(*) filter (where status not in ('submitted','ghosted','draft'))::int as answered,
      count(*) filter (where status in ('interview','final','offer'))::int as interviews,
      count(*) filter (where status = 'offer')::int as offers,
      count(*) filter (where status = 'rejected')::int as rejected,
      count(*) filter (where status = 'ghosted')::int as ghosted
    from applications where user_id = ${userId} and submitted_at >= ${from} and submitted_at < ${to}`;
  return r as unknown as Funnel;
}
