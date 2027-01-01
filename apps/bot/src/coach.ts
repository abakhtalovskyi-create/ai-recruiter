import { type WeekNumbers, coachMessage, coachWeek, match, translator } from "@air/core";
import { type Sql, digestRecipients, funnel, localTime, loadProfile, openJobs, paywall } from "@air/db";
import type { Call } from "./api.js";

const DAY = 86_400_000;

export async function weekNumbers(sql: Sql, userId: string, from: Date, to: Date): Promise<WeekNumbers> {
  const f = await funnel(sql, userId, from, to);
  const [m] = await sql<{ shown: number; picked: number }[]>`select count(*)::int as shown, count(*) filter (where decision = 'apply')::int as picked
    from matches where user_id = ${userId} and shown_at >= ${from} and shown_at < ${to}`;
  const p = await loadProfile(sql, userId);
  const jobs = p ? (await openJobs(sql, { days: 7, now: to })).filter((j) => Date.parse(j.firstSeenAt ?? j.publishedAt ?? "0") >= from.getTime()) : [];
  const eligibleWeek = p ? jobs.filter((j) => match(p, j, { quick: true }).eligible).length : 0;
  return { ...f, shown: m?.shown ?? 0, picked: m?.picked ?? 0, eligibleWeek };
}

/** Hourly, for those where it is Monday 10:00 (at: null sends to everybody): last week's funnel, the leak, three experiments. Stored in coach_weeks. */
export async function sendWeeklyCoach(sql: Sql, tg: Call, now = new Date(), log = (..._: unknown[]) => {}, at: number | null = null) {
  const weekStart = new Date(now.getTime() - 7 * DAY), prevStart = new Date(now.getTime() - 14 * DAY);
  let sent = 0;
  for (const r of await digestRecipients(sql, paywall() ? "paid" : undefined, now)) {
    const here = localTime(r.tz, now), t = translator(r.locale, r.country);
    if (at !== null && !(here.monday && here.hour === at)) continue;
    try {
      const w = await weekNumbers(sql, r.userId, weekStart, now);
      const last = await weekNumbers(sql, r.userId, prevStart, weekStart);
      const c = coachWeek(t, w, last);
      await sql`insert into coach_weeks (user_id, week_start, plan, review, sent_at)
        values (${r.userId}, ${weekStart.toISOString().slice(0, 10)}, ${sql.json({ experiments: c.experiments } as never)}, ${sql.json({ numbers: w, bottleneck: c.bottleneck } as never)}, ${now})
        on conflict (user_id, week_start) do update set plan = excluded.plan, review = excluded.review, sent_at = excluded.sent_at`;
      await tg("sendMessage", { chat_id: r.chatId, text: coachMessage(t, c) });
      sent++;
    } catch (e) { log("coach fail", r.userId, String(e)); }
    await new Promise((res) => setTimeout(res, 200));
  }
  return { sent };
}
