import { type CoachWeek, ENOUGH, MARKET_ENOUGH, type Need, PAUSE_DAYS, type Score, type StepKey, WEEK_GOAL, type Width, isStep, narrower, nextStep, score, weekCounts, weekTarget } from "@air/core";
import { advisedSteps } from "./analysis.js";
import type { Sql } from "./client.js";
import { accessUntil, paywall } from "./payments.js";

/**
 * The person's way to a job: the talk, the direction, weeks with a plan, the date. Weeks are opened
 * when somebody looks, so nothing has to run in the background, and a count is always made from the
 * applications and steps themselves.
 */
const DAY = 86_400_000, WEEK = 7 * DAY;

/** What was promised on the day the guarantee began. Later changes of the rules do not touch it. */
export interface Terms { version: 1; weekGoal: number; enough: number; pauseDays: number }
const TERMS: Terms = { version: 1, weekGoal: WEEK_GOAL, enough: ENOUGH, pauseDays: PAUSE_DAYS };

export interface Journey {
  id: string; userId: string; status: "talk" | "active" | "found" | "claimed" | "replaced"; need: Need; role: string | null; changed: boolean; width: Width | null;
  termWeeks: number; startedAt: Date | null; dueAt: Date | null; pausedAt: Date | null; pausedDays: number; guaranteed: boolean; terms: Terms | null; coversFrom: Date | null; endedAt: Date | null;
}
export interface Week { n: number; startsAt: Date; endsAt: Date; target: number; sent: number; step: StepKey; note: string | null; stepAt: Date | null; /** Under the guarantee only weeks with a paid subscription count. */ paid: boolean; counts: boolean }

const toJourney = (r: Record<string, any>): Journey => ({
  id: r.id, userId: r.user_id, status: r.status, need: r.need, role: r.role, changed: r.changed, width: r.width, termWeeks: r.term_weeks ?? 0, startedAt: r.started_at, dueAt: r.due_at,
  pausedAt: r.paused_at, pausedDays: Number(r.paused_days), guaranteed: r.guaranteed, terms: r.terms, coversFrom: r.covers_from, endedAt: r.ended_at,
});

/** Is the money-back promise switched on, and for whom. In Ukraine it waits for a lawyer under its own switch. */
export interface Pledge { on: boolean; ua: boolean; max: number }
export const promiseFromEnv = (env: Record<string, string | undefined> = process.env): Pledge => ({ on: env.GUARANTEE === "1" && paywall(env), ua: env.GUARANTEE_UA === "1", max: Math.trunc(Number(env.GUARANTEE_MAX ?? 100)) || 0 });
export const promisedIn = (country: string | null | undefined, p = promiseFromEnv()) => p.on && !!country && (country !== "UA" || p.ua);
/** Places taken: everybody the promise was ever given to. */
export async function promisesLeft(sql: Sql, p = promiseFromEnv()): Promise<number> {
  const [r] = await sql<{ n: number }[]>`select count(distinct user_id)::int as n from journeys where guaranteed`;
  return Math.max(0, p.max - r!.n);
}

/** The journey that is going on, or the last one that ended. */
export async function journeyOf(sql: Sql, userId: string): Promise<Journey | null> {
  const [r] = await sql`select * from journeys where user_id = ${userId} and status <> 'replaced' order by (status in ('talk','active')) desc, created_at desc limit 1`;
  return r ? toJourney(r) : null;
}

/** Saves the answers of the first talk. A journey already under way keeps its direction and its date. */
export async function saveNeed(sql: Sql, userId: string, need: Need): Promise<void> {
  const r = await sql`update journeys set need = ${sql.json(need as never)} where user_id = ${userId} and status in ('talk','active')`;
  if (!r.count) await sql`insert into journeys (user_id, need) values (${userId}, ${sql.json(need as never)}) on conflict do nothing`;
}

export interface Start { role: string; changed: boolean; width: Width; weeks: number; now?: Date; bottleneck?: CoachWeek["bottleneck"] }
const first = (need: Need, changed: boolean, lead: StepKey[]) => nextStep([], { lead, newcomer: changed || need.why === "first", urgent: need.why === "lost" || need.why === "soon" });

/** Chooses the direction and sets the date. Another direction later begins a new count, and the payments already covered stay covered. */
export async function startJourney(sql: Sql, userId: string, s: Start): Promise<Journey | null> {
  const now = s.now ?? new Date(), v = await viewJourney(sql, userId, { now });
  return sql.begin(async (_tx) => {
    const tx = _tx as unknown as Sql;
    const [was] = await tx`select * from journeys where user_id = ${userId} and status in ('talk','active') for update`;
    if (!was) return null;
    // Past its date the promise is over. Once too many weeks are missed a new count begins with new payments only.
    return begin(tx, was, { ...s, now }, was.guaranteed && v && !v.over ? { terms: was.terms, from: v.score.kept ? was.covers_from : now } : null);
  }) as Promise<Journey | null>;
}
async function begin(tx: Sql, was: Record<string, any>, s: Start & { now: Date }, g: { terms: Terms; from: Date } | null): Promise<Journey> {
  const due = new Date(+s.now + s.weeks * WEEK), again = was.status === "active";
  if (again) await tx`update journeys set status = 'replaced', ended_at = ${s.now} where id = ${was.id}`;
  const [r] = again
    ? await tx`insert into journeys (user_id, status, need, role, changed, width, term_weeks, started_at, due_at, guaranteed, terms, covers_from)
        values (${was.user_id}, 'active', ${tx.json(was.need)}, ${s.role}, ${s.changed}, ${tx.json(s.width as never)}, ${s.weeks}, ${s.now}, ${due}, ${!!g}, ${g ? tx.json(g.terms as never) : null}, ${g?.from ?? null}) returning *`
    : await tx`update journeys set status = 'active', role = ${s.role}, changed = ${s.changed}, width = ${tx.json(s.width as never)}, term_weeks = ${s.weeks}, started_at = ${s.now}, due_at = ${due},
        guaranteed = ${!!g}, terms = ${g ? tx.json(g.terms as never) : null}, covers_from = ${g?.from ?? null} where id = ${was.id} returning *`;
  await tx`insert into journey_weeks (journey_id, n, starts_at, ends_at, step) values (${r!.id}, 1, ${s.now}, ${new Date(+s.now + WEEK)}, ${first(was.need, s.changed, await leadOf(tx, was.user_id))})`;
  return toJourney(r!);
}

export type NoPromise = "off" | "country" | "full" | "no_access" | "market" | "no_journey" | "already";
/** Why the promise can't be given now, or null. Nobody is promised a job where there are too few of them. */
export async function whyNoPromise(sql: Sql, userId: string, o: { country: string | null; jobs: number; now?: Date; p?: Pledge }): Promise<NoPromise | null> {
  const p = o.p ?? promiseFromEnv(), now = o.now ?? new Date();
  if (!p.on) return "off";
  if (!promisedIn(o.country, p)) return "country";
  const j = await journeyOf(sql, userId);
  if (j?.guaranteed && j.status === "active") return "already";
  if (j?.status !== "active") return "no_journey";
  if (o.jobs < MARKET_ENOUGH) return "market";
  if (!(await promisesLeft(sql, p))) return "full";
  const until = await accessUntil(sql, userId);
  return until && until > now ? null : "no_access";
}
/** The person agreed to the rules: the count begins today, under the terms of today. */
export async function giveGuarantee(sql: Sql, userId: string, o: { country: string | null; jobs: number; weeks: number; width: Width; now?: Date; p?: Pledge }): Promise<NoPromise | null> {
  const now = o.now ?? new Date();
  return sql.begin(async (_tx) => {
    const tx = _tx as unknown as Sql;
    // Two people taking the last place at the same moment wait for each other here.
    await tx`select pg_advisory_xact_lock(hashtext('guarantee'))`;
    const no = await whyNoPromise(tx, userId, { ...o, now });
    if (no) return no;
    const [was] = await tx`select * from journeys where user_id = ${userId} and status = 'active' for update`;
    await begin(tx, was!, { role: was!.role, changed: was!.changed, width: o.width, weeks: o.weeks, now }, { terms: TERMS, from: now });
    await tx`insert into consents (user_id, purpose, granted) values (${userId}, ${`guarantee_${TERMS.version}`}, true)`;
    return null;
  }) as Promise<NoPromise | null>;
}

/** Ends a pause that has used up all its days, then opens the weeks that have begun since. */
async function catchUp(sql: Sql, j: Journey, now: Date, bottleneck?: CoachWeek["bottleneck"]): Promise<Journey> {
  if (j.pausedAt) {
    const ends = new Date(+j.pausedAt + Math.max(0, PAUSE_DAYS - j.pausedDays) * DAY);
    if (now < ends) return j;
    j = (await endPause(sql, j, ends)) ?? j;
  }
  for (;;) {
    const weeks = await sql`select n, ends_at, step, step_at from journey_weeks where journey_id = ${j.id} order by n`, last = weeks.at(-1);
    if (!last || last.ends_at > now || last.n >= j.termWeeks) return j;
    const done = weeks.filter((w) => w.step_at && isStep(w.step)).map((w) => w.step as StepKey);
    const step = nextStep(done, { bottleneck, lead: await leadOf(sql, j.userId), newcomer: j.changed || j.need.why === "first", urgent: j.need.why === "lost" || j.need.why === "soon" });
    await sql`insert into journey_weeks (journey_id, n, starts_at, ends_at, step) values (${j.id}, ${last.n + 1}, ${last.ends_at}, ${new Date(+last.ends_at + WEEK)}, ${step}) on conflict do nothing`;
  }
}
/** The days on pause move the end of the current week and the date itself. */
async function endPause(sql: Sql, j: Journey, at: Date): Promise<Journey | null> {
  const days = (+at - +j.pausedAt!) / DAY;
  return sql.begin(async (_tx) => {
    const tx = _tx as unknown as Sql;
    const [r] = await tx`update journeys set paused_at = null, paused_days = paused_days + ${days}, due_at = due_at + make_interval(secs => ${days * 86_400}) where id = ${j.id} and paused_at is not null returning *`;
    if (!r) return null;
    await tx`update journey_weeks set ends_at = ends_at + make_interval(secs => ${days * 86_400}) where journey_id = ${j.id} and n = (select max(n) from journey_weeks where journey_id = ${j.id})`;
    return toJourney(r);
  }) as Promise<Journey | null>;
}

const leadOf = async (sql: Sql, userId: string) => (await advisedSteps(sql, userId)).map((s) => s.step);

export async function weeksOf(sql: Sql, j: Journey): Promise<Week[]> {
  const rows = await sql`select w.*, (select count(*)::int from applications a where a.user_id = ${j.userId} and a.status <> 'draft' and a.submitted_at >= w.starts_at and a.submitted_at < w.ends_at) as sent,
      exists (select 1 from orders o where o.user_id = ${j.userId} and o.status in ('approved','refunded') and o.starts_at < w.ends_at and o.access_until > w.starts_at) as paid
    from journey_weeks w where w.journey_id = ${j.id} order by w.n`;
  return rows.map((w) => {
    const paid = !j.guaranteed || w.paid, x = { sent: w.sent as number, target: w.target as number, step: !!w.step_at };
    return { n: w.n, startsAt: w.starts_at, endsAt: w.ends_at, target: w.target, sent: w.sent, step: isStep(w.step) ? w.step : "people", note: w.step_note, stepAt: w.step_at, paid, counts: paid && weekCounts(x) };
  });
}

export interface View { j: Journey; weeks: Week[]; /** The week going on now; none once the term is over. */ week: Week | null; passed: number; score: Score; over: boolean }
/** Everything the page shows. left: suitable jobs the person has not answered yet, it lowers the goal when there are few. */
export async function viewJourney(sql: Sql, userId: string, o: { now?: Date; left?: number; width?: Width; bottleneck?: CoachWeek["bottleneck"] } = {}): Promise<View | null> {
  const now = o.now ?? new Date();
  let j = await journeyOf(sql, userId);
  if (!j?.startedAt) return null;
  if (j.status === "active") j = await catchUp(sql, j, now, o.bottleneck);
  let weeks = await weeksOf(sql, j);
  const at = (w: Week) => w.startsAt <= now && (w.endsAt > now || !!j!.pausedAt);
  const cur = j.status === "active" ? weeks.filter(at).at(-1) : undefined;
  // Once lowered the goal does not grow back: nobody is punished for jobs that came out on Sunday night.
  if (cur && o.left != null && !(j.width && o.width && narrower(j.width, o.width))) {
    const t = weekTarget(cur.sent, o.left);
    if (t < cur.target) { await sql`update journey_weeks set target = ${t} where journey_id = ${j.id} and n = ${cur.n} and target > ${t}`; weeks = await weeksOf(sql, j); }
  }
  const week = cur ? weeks.find((w) => w.n === cur.n)! : null, ended = weeks.filter((w) => w !== week);
  // The week going on counts as soon as it is done, and is never a missed one.
  const counted = weeks.filter((w) => w.counts).length, passed = ended.length + (week?.counts ? 1 : 0);
  return { j, weeks, week, passed, score: score(counted, passed, j.termWeeks, j.terms?.enough), over: !j.pausedAt && !!j.dueAt && j.dueAt <= now };
}

/** The step of the current week, with a line about what was done. */
export async function doStep(sql: Sql, userId: string, n: number, note: string, now = new Date()): Promise<boolean> {
  const text = note.trim().replace(/\s+/g, " ").slice(0, 1000);
  if (text.length < 3) return false;
  return (await sql`update journey_weeks w set step_note = ${text}, step_at = coalesce(step_at, ${now}) from journeys j
    where j.id = w.journey_id and j.user_id = ${userId} and j.status = 'active' and j.paused_at is null and w.n = ${Math.trunc(n) || 0} and w.starts_at <= ${now} and w.ends_at > ${now}`).count === 1;
}

export async function pauseJourney(sql: Sql, userId: string, on: boolean, now = new Date()): Promise<boolean> {
  const j = await journeyOf(sql, userId);
  if (j?.status !== "active") return false;
  if (!on) return !!j.pausedAt && !!(await endPause(sql, j, new Date(Math.min(+now, +j.pausedAt + (PAUSE_DAYS - j.pausedDays) * DAY))));
  // Less than a day left is not worth a pause, and after the date there is nothing to stop.
  if (j.pausedAt || PAUSE_DAYS - j.pausedDays < 1 || j.dueAt! <= now) return false;
  await catchUp(sql, j, now);
  return (await sql`update journeys set paused_at = ${now} where id = ${j.id} and paused_at is null`).count === 1;
}

/** The goal of it all. */
export async function foundJob(sql: Sql, userId: string, now = new Date()): Promise<boolean> {
  return (await sql`update journeys set status = 'found', ended_at = ${now}, paused_at = null where user_id = ${userId} and status = 'active'`).count === 1;
}
/** Pressed by mistake or the offer fell through. Only while nothing new has begun, and not after the date. */
export async function notFound(sql: Sql, userId: string, now = new Date()): Promise<boolean> {
  return (await sql`update journeys j set status = 'active', ended_at = null where user_id = ${userId} and status = 'found' and due_at > ${now}
    and not exists (select 1 from journeys x where x.user_id = ${userId} and x.status in ('talk','active')) and id = (select id from journeys where user_id = ${userId} and status = 'found' order by ended_at desc limit 1)`).count === 1;
}

export interface Owed { id: string; amount: number; currency: string }
/** Every payment that the promise covers: for access that lasted beyond the day it was given. */
export async function covered(sql: Sql, j: Journey): Promise<Owed[]> {
  if (!j.guaranteed || !j.coversFrom) return [];
  const rows = await sql`select id, amount, currency from orders where user_id = ${j.userId} and status = 'approved' and amount > 0 and access_until > ${j.coversFrom} order by paid_at`;
  return rows.map((r) => ({ id: r.id, amount: r.amount, currency: r.currency }));
}

export type Claim = "ok" | "early" | "weeks" | "none";
/** One press after the date: a request for every payment, and the journey is closed. A person sends the money, as with any refund. */
export async function claimGuarantee(sql: Sql, userId: string, now = new Date()): Promise<Claim> {
  const v = await viewJourney(sql, userId, { now });
  if (!v || !v.j.guaranteed || v.j.status !== "active") return "none";
  if (!v.over) return "early";
  if (v.score.counted < v.score.needed) return "weeks";
  return sql.begin(async (_tx) => {
    const tx = _tx as unknown as Sql;
    const r = await tx`update journeys set status = 'claimed', ended_at = ${now} where id = ${v.j.id} and status = 'active'`;
    if (!r.count) return "none";
    for (const o of await covered(tx, v.j)) await tx`insert into refund_requests (order_id, amount, reason) values (${o.id}, ${o.amount}, 'guarantee') on conflict do nothing`;
    return "ok";
  }) as Promise<Claim>;
}
