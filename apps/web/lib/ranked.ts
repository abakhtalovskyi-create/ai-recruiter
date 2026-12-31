import "server-only";
import { type DigestItem, type Job, type ProofProfile, TIER_ORDER, learnPreferences, rankJobs, replyLevel, silentDays, tier } from "@air/core";
import { decisionMap, decisionsFor } from "@air/db";
import { sql } from "./db";
import { confirmedOnly } from "./draft";
import { currentJobs } from "./jobs";

/**
 * The person's vacancies, best first, with what they already decided about each.
 * Vacancies they hid stay at the end even when the ranking has learned to skip them,
 * so a refusal can always be taken back.
 */
export async function rankedFor(p: ProofProfile): Promise<{ items: DigestItem[]; decisions: Awaited<ReturnType<typeof decisionMap>> }> {
  const [jobs, past, decisions] = await Promise.all([currentJobs(), decisionsFor(sql, p.userId), decisionMap(sql, p.userId)]);
  const mine = confirmedOnly(p), now = new Date(), items = rankJobs(mine, jobs, { now, prefs: learnPreferences(past) });
  const here = new Set(items.map((x) => x.job.id));
  const decided = jobs.filter((j) => decisions.has(j.id) && !here.has(j.id));
  // The same order everywhere: where they answer first, then the rest that fits, then partial fits.
  // Among those that fit but answer less, the livelier and the less crowded come first.
  const odds = (j: Job) => { const l = replyLevel(j), d = silentDays(j), n = j.signals?.applications30d ?? 40; return (l === 3 ? 30 : l === 2 ? 24 : l === 1 ? (d != null && d <= 7 ? 12 : 0) : 16) - Math.min(20, n / 15); };
  const all = [...items, ...rankJobs(mine, decided, { now })].map((x) => ({ x, t: TIER_ORDER.indexOf(tier(x.job, x.match)) }));
  const good = TIER_ORDER.indexOf("good");
  return { items: all.sort((a, b) => a.t - b.t || (a.t === good ? odds(b.x.job) + b.x.match.score / 4 - odds(a.x.job) - a.x.match.score / 4 : 0)).map((o) => o.x), decisions };
}
