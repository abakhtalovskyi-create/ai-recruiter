import "server-only";
import { type DigestItem, type ProofProfile, TIER_ORDER, learnPreferences, rankJobs, tier } from "@air/core";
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
  const all = [...items, ...rankJobs(mine, decided, { now })].map((x) => ({ x, t: TIER_ORDER.indexOf(tier(x.job, x.match)) }));
  return { items: all.sort((a, b) => a.t - b.t).map((o) => o.x), decisions };
}
