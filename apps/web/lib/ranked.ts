import "server-only";
import { type DigestItem, type ProofProfile, learnPreferences, rankJobs } from "@air/core";
import { decisionMap, decisionsFor } from "@air/db";
import { sql } from "./db";
import { confirmedOnly } from "./draft";
import { currentJobs } from "./jobs";

/**
 * The person's vacancies, best first, with what they already decided about each.
 * `learn: false` keeps companies they refused, for the list where a refusal can be undone.
 */
export async function rankedFor(p: ProofProfile, learn = true): Promise<{ items: DigestItem[]; decisions: Awaited<ReturnType<typeof decisionMap>> }> {
  const [jobs, past, decisions] = await Promise.all([currentJobs(), decisionsFor(sql, p.userId), decisionMap(sql, p.userId)]);
  return { items: rankJobs(confirmedOnly(p), jobs, { now: new Date(), prefs: learn ? learnPreferences(past) : undefined }), decisions };
}
