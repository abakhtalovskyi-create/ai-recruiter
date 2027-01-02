import type { Sql } from "./client.js";

/** What came of it for everybody, the good and the bad alike. Administrators’ own accounts are left out. */
export interface Results { started: number; found: number; /** The date came and there was no job. */ late: number; going: number; /** People whose money was returned under the guarantee. */ returned: number; /** Half of those who found a job did it within so many weeks. */ weeks: number | null }
/** With fewer finished plans the numbers say nothing, and might point at a person. */
export const RESULTS_FROM = 20;

export async function results(sql: Sql, now = new Date()): Promise<Results> {
  const [r] = await sql`with person as (
      select j.user_id, min(j.started_at) as began, max(j.ended_at) filter (where j.status = 'found') as got,
        bool_or(j.status = 'claimed' or (j.due_at <= coalesce(j.ended_at, ${now}) and j.paused_at is null and j.status <> 'found')) as late
      from journeys j join auth.users u on u.id = j.user_id where j.started_at is not null and not u.is_admin group by j.user_id)
    select count(*)::int as started, count(got)::int as found, count(*) filter (where got is null and late)::int as late,
      percentile_cont(0.5) within group (order by extract(epoch from got - began) / 604800) filter (where got is not null) as weeks,
      (select count(distinct o.user_id)::int from refund_requests q join orders o on o.id = q.order_id where q.reason = 'guarantee' and q.done_at is not null) as returned
    from person`;
  return { started: r!.started, found: r!.found, late: r!.late, going: r!.started - r!.found - r!.late, returned: r!.returned, weeks: r!.weeks == null ? null : Math.max(1, Math.round(Number(r!.weeks))) };
}
export const enoughResults = (r: Results) => r.found + r.late >= RESULTS_FROM;

/** How a company treats our people. */
export interface OurReplies { people: number; answered: number }
/** Below this a line about a company could point at a person. */
export const REPLIES_FROM = 5;
/**
 * Only applications three weeks old or more, so that everybody had time to answer, and only from people
 * who have marked an answer at least once: a tracker nobody fills in would make every company look silent.
 */
export async function ourReplies(sql: Sql, company: string, now = new Date()): Promise<OurReplies | null> {
  const day = 86_400_000;
  const [r] = await sql`select count(distinct a.user_id)::int as people, count(distinct a.user_id) filter (where a.status in ('screen','interview','final','offer','rejected'))::int as answered
    from applications a join jobs j on j.id = a.job_id
    where lower(j.company) = lower(${company}) and a.status not in ('draft','withdrawn') and a.submitted_at between ${new Date(+now - 180 * day)} and ${new Date(+now - 21 * day)}
      and exists (select 1 from applications x where x.user_id = a.user_id and x.status in ('screen','interview','final','offer','rejected'))`;
  return r!.people >= REPLIES_FROM ? { people: r!.people, answered: r!.answered } : null;
}
