import { randomBytes } from "node:crypto";
import type { Sql } from "./client.js";
import { BOARD_SOURCES, FEEDS, type PayCurrency } from "@air/core";
import { accessUntil } from "./payments.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function logAdmin(sql: Sql, adminId: string, action: string, target?: string): Promise<void> {
  await sql`insert into admin_log (admin_id, action, target) values (${adminId}, ${action}, ${target ?? null})`;
}

export async function setAdmin(sql: Sql, email: string, on: boolean): Promise<string | undefined> {
  const [r] = await sql<{ id: string }[]>`update auth.users set is_admin = ${on} where lower(email) = ${email.trim().toLowerCase()} returning id`;
  return r?.id;
}

export interface Overview {
  users: number; new7d: number; active7d: number; withCv: number; confirmed: number; telegram: number;
  drafted: number; applied: number; applications: number; interviews: number; offers: number;
  cvWaiting: number; cvFailed: number; openJobs: number; newJobs24h: number; revenue30d: Partial<Record<PayCurrency, number>>; paying: number;
}

export async function overview(sql: Sql): Promise<Overview> {
  const [r] = await sql`select
    (select count(*)::int from auth.users) as users,
    (select count(*)::int from auth.users where created_at > now() - interval '7 days') as "new7d",
    (select count(*)::int from auth.users where last_seen_at > now() - interval '7 days') as "active7d",
    (select count(distinct user_id)::int from cv_uploads) as "withCv",
    (select count(distinct user_id)::int from facts where confirmed) as confirmed,
    (select count(*)::int from profiles where telegram_chat_id is not null) as telegram,
    (select count(distinct user_id)::int from drafts) as drafted,
    (select count(distinct user_id)::int from applications where submitted_at is not null) as applied,
    (select count(*)::int from applications where submitted_at is not null) as applications,
    (select count(*)::int from applications where status in ('interview','final','offer')) as interviews,
    (select count(*)::int from applications where status = 'offer') as offers,
    (select count(*)::int from cv_uploads where status in ('parsed','processing')) as "cvWaiting",
    (select count(*)::int from cv_uploads where status = 'failed') as "cvFailed",
    (select count(*)::int from jobs where closed_at is null) as "openJobs",
    (select count(*)::int from jobs where first_seen_at > now() - interval '24 hours') as "newJobs24h",
    (select coalesce(json_object_agg(currency, n), '{}') from (select currency, sum(amount - coalesce(refunded, 0)) as n from orders where status in ('approved','refunded') and amount > 0 and paid_at > now() - interval '30 days' group by currency) x) as "revenue30d",
    (select count(distinct user_id)::int from orders where status = 'approved' and amount > 0 and access_until > now()) as paying`;
  return r as unknown as Overview;
}

export interface SourceHealth { source: string; open: number; lastOk: Date | null; lastError: string | null; lastErrorAt: Date | null; failed24h: number }

export async function sourceHealth(sql: Sql): Promise<SourceHealth[]> {
  const rows = await sql`select b.source,
      (select count(*)::int from jobs j where (j.source = b.source or (b.source = 'boards' and j.source in ${sql(BOARD_SOURCES)})) and j.closed_at is null) as open,
      (select max(finished_at) from crawl_runs r where r.source = b.source and r.error is null) as last_ok,
      e.error as last_error, e.finished_at as last_error_at,
      (select count(*)::int from crawl_runs r where r.source = b.source and r.error is not null and r.started_at > now() - interval '24 hours') as failed
    from (select distinct source from crawl_queries union select 'boards'
      union select distinct source from crawl_runs where source = any(${[...FEEDS]}) and started_at > now() - interval '7 days') b
    left join lateral (select error, finished_at from crawl_runs r where r.source = b.source and r.error is not null order by id desc limit 1) e on true
    order by b.source`;
  return rows.map((r) => ({ source: r.source, open: r.open, lastOk: r.last_ok, lastError: r.last_error, lastErrorAt: r.last_error_at, failed24h: r.failed }));
}

export async function statusKeys(sql: Sql): Promise<Map<string, { at: Date; value: Record<string, unknown> }>> {
  const rows = await sql<{ key: string; value: Record<string, unknown>; at: Date }[]>`select key, value, at from system_status`;
  return new Map(rows.map((r) => [r.key, { at: r.at, value: r.value }]));
}

export interface UserRow {
  id: string; email: string; createdAt: Date; lastSeenAt: Date | null; isAdmin: boolean; blocked: boolean;
  headline: string | null; cvs: number; facts: number; confirmed: number; applications: number; telegram: boolean; accessUntil: Date | null;
}

export const PAGE = 50;
const like = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

export async function listUsers(sql: Sql, o: { q?: string; page?: number; size?: number } = {}): Promise<{ rows: UserRow[]; total: number }> {
  const q = like(o.q?.trim() ?? ""), size = o.size ?? PAGE;
  const [t] = await sql<{ n: number }[]>`select count(*)::int as n from auth.users u left join profiles p on p.user_id = u.id
    where u.email ilike ${q} or p.headline ilike ${q}`;
  const rows = await sql`select u.id, u.email, u.created_at, u.last_seen_at, u.is_admin, u.blocked_at, p.headline, p.telegram_chat_id,
      (select count(*)::int from cv_uploads c where c.user_id = u.id) as cvs,
      (select count(*)::int from facts f where f.user_id = u.id) as facts,
      (select count(*)::int from facts f where f.user_id = u.id and f.confirmed) as confirmed,
      (select count(*)::int from applications a where a.user_id = u.id and a.submitted_at is not null) as applications,
      (select max(access_until) from orders o where o.user_id = u.id and o.status = 'approved') as access_until
    from auth.users u left join profiles p on p.user_id = u.id
    where u.email ilike ${q} or p.headline ilike ${q}
    order by u.created_at desc, u.id limit ${size} offset ${(Math.max(1, o.page ?? 1) - 1) * size}`;
  return { total: t!.n, rows: rows.map((r) => ({
    id: r.id, email: r.email, createdAt: r.created_at, lastSeenAt: r.last_seen_at, isAdmin: r.is_admin, blocked: !!r.blocked_at,
    headline: r.headline, cvs: r.cvs, facts: r.facts, confirmed: r.confirmed, applications: r.applications, telegram: r.telegram_chat_id != null, accessUntil: r.access_until,
  })) };
}

export async function getAccount(sql: Sql, id: string): Promise<{ id: string; email: string; createdAt: Date; lastSeenAt: Date | null; isAdmin: boolean; blockedAt: Date | null } | undefined> {
  if (!UUID.test(id)) return undefined;
  const [r] = await sql`select id, email, created_at, last_seen_at, is_admin, blocked_at from auth.users where id = ${id}`;
  return r && { id: r.id, email: r.email, createdAt: r.created_at, lastSeenAt: r.last_seen_at, isAdmin: r.is_admin, blockedAt: r.blocked_at };
}

/** Blocking also ends the person's open sessions (sessionAccount refuses blocked accounts) and the daily digest. */
export async function setBlocked(sql: Sql, id: string, on: boolean): Promise<void> {
  await sql`update auth.users set blocked_at = ${on ? new Date() : null} where id = ${id} and not is_admin`;
}

/** Free access for `days`, added on top of what the person already has. */
export async function giftAccess(sql: Sql, userId: string, days: number, now = new Date()): Promise<Date> {
  const cur = await accessUntil(sql, userId);
  const until = new Date(Math.max(cur?.getTime() ?? 0, now.getTime()) + days * 86_400_000);
  const id = `gift-${now.getTime()}-${randomBytes(3).toString("hex")}`;
  await sql`insert into orders (id, user_id, plan, amount, status, paid_at, access_until) values (${id}, ${userId}, 'gift', 0, 'approved', ${now}, ${until})`;
  return until;
}

export interface CvRow { id: string; userId: string; email: string; fileName: string; status: string; error: string | null; attempts: number; chars: number; createdAt: Date }

export async function listCvs(sql: Sql, o: { all?: boolean; userId?: string } = {}): Promise<CvRow[]> {
  const rows = await sql`select c.id, c.user_id, u.email, c.file_name, c.status, c.error, c.attempts, coalesce(length(c.text), 0) as chars, c.created_at
    from cv_uploads c join auth.users u on u.id = c.user_id
    where ${o.userId ? sql`c.user_id = ${o.userId}` : o.all ? sql`true` : sql`c.status in ('parsed','processing','failed')`}
    order by (c.status = 'failed') desc, c.created_at desc limit 100`;
  return rows.map((r) => ({ id: r.id, userId: r.user_id, email: r.email, fileName: r.file_name, status: r.status, error: r.error, attempts: r.attempts, chars: r.chars, createdAt: r.created_at }));
}

export interface JobListRow { id: string; source: string; title: string; company: string; url: string; closed: boolean; firstSeenAt: Date; lastSeenAt: Date; ghost: number | null; applications: number | null }

export async function listJobs(sql: Sql, o: { q?: string; source?: string; closed?: boolean; page?: number; size?: number } = {}): Promise<{ rows: JobListRow[]; total: number }> {
  const size = o.size ?? PAGE;
  const q = like(o.q?.trim() ?? "");
  const where = sql`(title ilike ${q} or company ilike ${q}) and ${o.source ? sql`source = ${o.source}` : sql`true`} and ${o.closed ? sql`closed_at is not null` : sql`closed_at is null`}`;
  const [t] = await sql<{ n: number }[]>`select count(*)::int as n from jobs where ${where}`;
  const rows = await sql`select id, source, title, company, url, closed_at, first_seen_at, last_seen_at, ghost_score, signals->>'applications30d' as apps
    from jobs where ${where} order by first_seen_at desc, id limit ${size} offset ${(Math.max(1, o.page ?? 1) - 1) * size}`;
  return { total: t!.n, rows: rows.map((r) => ({ id: r.id, source: r.source, title: r.title, company: r.company, url: r.url, closed: !!r.closed_at,
    firstSeenAt: r.first_seen_at, lastSeenAt: r.last_seen_at, ghost: r.ghost_score, applications: r.apps == null ? null : Number(r.apps) })) };
}

export interface QueryRow { source: string; query: string; pages: number; active: boolean; lastAt: Date | null; seen: number | null; error: string | null }

export async function listQueries(sql: Sql): Promise<QueryRow[]> {
  const rows = await sql`select q.source, q.query, q.pages, q.active, r.finished_at, r.seen, r.error from crawl_queries q
    left join lateral (select finished_at, seen, error from crawl_runs r where r.source = q.source and r.board = q.query order by id desc limit 1) r on true
    order by q.source, q.query`;
  return rows.map((r) => ({ source: r.source, query: r.query, pages: r.pages, active: r.active, lastAt: r.finished_at, seen: r.seen, error: r.error }));
}

export async function saveQuery(sql: Sql, q: { source: string; query: string; pages: number; active: boolean }): Promise<void> {
  if (!["djinni", "dou", "jooble"].includes(q.source) || !q.query.trim()) return;
  const pages = Math.min(20, Math.max(1, Math.round(q.pages) || 1));
  await sql`insert into crawl_queries (source, query, pages, active) values (${q.source}, ${q.query.trim().slice(0, 80)}, ${pages}, ${q.active})
    on conflict (source, query) do update set pages = excluded.pages, active = excluded.active`;
}

export interface OrderRow { id: string; userId: string; email: string; plan: string; amount: number; currency: PayCurrency; status: string; createdAt: Date; paidAt: Date | null; accessUntil: Date | null }

export async function listOrders(sql: Sql, o: { userId?: string } = {}): Promise<OrderRow[]> {
  const rows = await sql`select o.*, u.email from orders o left join auth.users u on u.id = o.user_id
    where ${o.userId ? sql`o.user_id = ${o.userId}` : sql`true`} order by o.created_at desc limit 200`;
  return rows.map((r) => ({ id: r.id, userId: r.user_id, email: r.email, plan: r.plan, amount: r.amount, currency: r.currency, status: r.status, createdAt: r.created_at, paidAt: r.paid_at, accessUntil: r.access_until }));
}

export async function recentAdminLog(sql: Sql, limit = 30): Promise<{ at: Date; email: string | null; action: string; target: string | null }[]> {
  return sql<{ at: Date; email: string | null; action: string; target: string | null }[]>`
    select l.at, u.email, l.action, l.target from admin_log l left join auth.users u on u.id = l.admin_id order by l.id desc limit ${limit}`;
}

/** How far a person has got. Each step includes the ones before it. */
export const STAGES = ["registered", "cv", "facts", "draft", "applied", "interview"] as const;
export type Stage = (typeof STAGES)[number];
export interface Person { id: string; email: string; stage: Stage; createdAt: Date; lastSeenAt: Date | null }

export async function people(sql: Sql, limit = 600): Promise<Person[]> {
  return sql<Person[]>`select u.id, u.email, u.created_at as "createdAt", u.last_seen_at as "lastSeenAt", case
      when exists (select 1 from applications a where a.user_id = u.id and a.status in ('interview','final','offer')) then 'interview'
      when exists (select 1 from applications a where a.user_id = u.id and a.submitted_at is not null) then 'applied'
      when exists (select 1 from drafts d where d.user_id = u.id) then 'draft'
      when exists (select 1 from facts f where f.user_id = u.id and f.confirmed) then 'facts'
      when exists (select 1 from cv_uploads c where c.user_id = u.id) then 'cv'
      else 'registered' end as stage
    from auth.users u where not u.is_admin order by u.created_at desc limit ${limit}`;
}

/** Of the people who had a full day to do it (last 30 days), how many confirmed their facts within a day. */
export async function activation(sql: Sql): Promise<{ of: number; done: number }> {
  const [r] = await sql<{ of: number; done: number }[]>`select count(*)::int as of,
      count(*) filter (where exists (select 1 from events e where e.user_id = u.id and e.name = 'facts_confirmed' and e.at <= u.created_at + interval '24 hours'))::int as done
    from auth.users u where not u.is_admin and u.created_at between now() - interval '30 days' and now() - interval '24 hours'`;
  return r!;
}

export interface Day { day: string; registered: number; applied: number }
export async function daily(sql: Sql, days = 14): Promise<Day[]> {
  return sql<Day[]>`select to_char(d, 'YYYY-MM-DD') as day,
      (select count(*)::int from auth.users u where not u.is_admin and (u.created_at at time zone 'Europe/Kyiv')::date = d::date) as registered,
      (select count(*)::int from applications a where (a.submitted_at at time zone 'Europe/Kyiv')::date = d::date) as applied
    from generate_series((now() at time zone 'Europe/Kyiv')::date - ${days - 1}::int, (now() at time zone 'Europe/Kyiv')::date, interval '1 day') d order by d`;
}

export interface FeedItem { at: Date; userId: string; email: string; kind: "registered" | "cv" | "cv_failed" | "confirmed" | "applied" | "status" | "paid"; note: string | null }
export async function feed(sql: Sql, limit = 14): Promise<FeedItem[]> {
  return sql<FeedItem[]>`select x.at, x.user_id as "userId", u.email, x.kind, x.note from (
      (select created_at as at, id as user_id, 'registered' as kind, null as note from auth.users order by created_at desc limit ${limit})
      union all (select created_at, user_id, case when status = 'failed' then 'cv_failed' else 'cv' end, file_name from cv_uploads order by created_at desc limit ${limit})
      union all (select at, user_id, 'confirmed', null from events where name = 'facts_confirmed' order by at desc limit ${limit})
      union all (select a.submitted_at, a.user_id, 'applied', j.title || ', ' || j.company from applications a join jobs j on j.id = a.job_id where a.submitted_at is not null order by a.submitted_at desc limit ${limit})
      union all (select a.status_changed_at, a.user_id, 'status', a.status from applications a where a.status not in ('draft','submitted') order by a.status_changed_at desc limit ${limit})
      union all (select paid_at, user_id, 'paid', amount::text || ' ' || currency from orders where status = 'approved' and amount > 0 and paid_at is not null order by paid_at desc limit ${limit})
    ) x join auth.users u on u.id = x.user_id order by x.at desc limit ${limit}`;
}

export interface Attention { kind: "cv_failed" | "cv_slow" | "stuck" | "declined"; id: string; userId: string; email: string; note: string | null; at: Date }
/** Things a person has to look at, the most urgent first. */
export async function attention(sql: Sql): Promise<Attention[]> {
  return sql<Attention[]>`select x.kind, x.id, x.user_id as "userId", u.email, x.note, x.at from (
      select 1 as rank, 'cv_failed' as kind, c.id::text as id, c.user_id, c.error as note, c.created_at as at from cv_uploads c where c.status = 'failed'
        and not exists (select 1 from cv_uploads n where n.user_id = c.user_id and n.created_at > c.created_at)
      union all select 2, 'declined', o.id, o.user_id, o.amount::text || ' ' || o.currency, o.created_at from orders o where o.status = 'declined' and o.created_at > now() - interval '3 days'
        and not exists (select 1 from orders n where n.user_id = o.user_id and n.status = 'approved' and n.created_at > o.created_at)
      union all select 3, 'cv_slow', c.id::text, c.user_id, null, c.created_at from cv_uploads c where c.status in ('parsed','processing') and c.created_at < now() - interval '15 minutes'
      union all select 4, 'stuck', p.user_id::text, p.user_id, null, min(f.created_at) from profiles p join facts f on f.user_id = p.user_id group by p.user_id having bool_and(not f.confirmed) and min(f.created_at) < now() - interval '1 day' and min(f.created_at) > now() - interval '14 days'
    ) x join auth.users u on u.id = x.user_id where u.blocked_at is null order by x.rank, x.at desc limit 50`;
}

/** For how many open vacancies we know whether they answer. */
export async function replyCoverage(sql: Sql): Promise<{ level: string | null; jobs: number }[]> {
  return sql<{ level: string | null; jobs: number }[]>`select signals->>'responseActivity' as level, count(*)::int as jobs from jobs where closed_at is null group by 1`;
}
