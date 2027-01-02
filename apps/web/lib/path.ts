import "server-only";
import { llmMode } from "@air/core/src/llm/claude-cli";
import { type CoachWeek, type Direction, type Need, type ProofProfile, type Width, coachWeek, measure, neighbours, termWeeks, translator } from "@air/core";
import { type AnalysisState, accessUntil, analysisOf, askAnalysis, funnel, listApplications, paywall, viewJourney } from "@air/db";
import { sql } from "./db";
import { confirmedOnly } from "./draft";
import { currentJobs } from "./jobs";
import { rankedFor } from "./ranked";

export const widthOf = (p: ProofProfile): Width => ({ roles: p.targetRoles, workplaces: p.workplaces, countries: p.workAuthorization, cities: p.locations, floor: p.salaryFloor?.amount ?? null, currency: p.salaryFloor?.currency ?? null });
export const weeksFor = (p: ProofProfile, role: string, country: string | null, changed = false) => termWeeks(role, { seniority: p.seniority, country, changed });

/** Comparing a person with every occupation takes a second or two, and the market does not change within the hour. */
const TTL = 3_600_000, KEEP = 200;
const g = globalThis as unknown as { __around?: Map<string, { at: number; r: ReturnType<typeof neighbours> }> };
export async function around(p: ProofProfile): Promise<ReturnType<typeof neighbours>> {
  const mem = (g.__around ??= new Map()), key = JSON.stringify([p.userId, widthOf(p), p.seniority, p.yearsExperience, p.englishLevel, p.languages, p.skills.map((s) => s.key)]), had = mem.get(key);
  if (had && Date.now() - had.at < TTL) return had.r;
  const jobs = await currentJobs(), r = neighbours(confirmedOnly(p), jobs, new Date());
  if (jobs.length) { if (mem.size >= KEEP) mem.delete(mem.keys().next().value!); mem.set(key, { at: Date.now(), r }); }
  return r;
}
export const ownMarket = async (p: ProofProfile): Promise<Direction> => measure(confirmedOnly(p), p.targetRoles, await currentJobs(), new Date());

/** Where the search is stuck, by the last four weeks. It decides what the next step is. */
async function stuck(userId: string): Promise<CoachWeek["bottleneck"]> {
  const now = new Date(), f = await funnel(sql, userId, new Date(+now - 28 * 86_400_000), now);
  return coachWeek(translator("en"), { ...f, shown: 0, picked: 0, eligibleWeek: 5 }).bottleneck;
}

/** The journey with its goal for the week, counted over the same jobs as the market of the direction: five applications, or as many as there are jobs to answer. */
export async function myPath(p: ProofProfile) {
  const [{ items }, apps, skipped, bottleneck] = await Promise.all([rankedFor(p), listApplications(sql, p.userId), sql<{ job_id: string; at: Date }[]>`select job_id, created_at as at from matches where user_id = ${p.userId} and decision = 'skip'`, stuck(p.userId)]);
  // A job hidden this week still counts as one we have shown: hiding everything does not make the goal smaller.
  const sent = new Set(apps.map((a) => a.jobId)), old = new Set(skipped.filter((s) => +s.at < Date.now() - 7 * 86_400_000).map((s) => s.job_id));
  const left = items.filter((x) => !sent.has(x.job.id) && !old.has(x.job.id)).length;
  // While the first crawl is running there is nothing to measure yet, and the goal stays as it was.
  const known = (await currentJobs()).length > 0;
  return { view: await viewJourney(sql, p.userId, { ...(known && { left }), width: widthOf(p), bottleneck }), left, apps };
}

/** The deep read and whether a new one may be asked for. The first is asked for here, as soon as there is something to read. */
export async function myAnalysis(p: ProofProfile, need: Need): Promise<(AnalysisState & { mayAsk: "yes" | "later" | "paid" }) | null> {
  if (llmMode() === "none") { const s = await analysisOf(sql, p, need); return s.done ? { ...s, open: null, mayAsk: "later" } : null; }
  await askAnalysis(sql, p, need, { first: true });
  const s = await analysisOf(sql, p, need), early = !!s.open || (!!s.again && s.again > new Date());
  return { ...s, mayAsk: early ? "later" : (await mayPayFor(p.userId, s)) ? "yes" : "paid" };
}
/** One finished read is free for everybody, the next ones belong to the subscription. */
async function mayPayFor(userId: string, s: AnalysisState): Promise<boolean> {
  if (!s.done || !paywall()) return true;
  const until = await accessUntil(sql, userId);
  return !!until && until > new Date();
}
