import { type AnalysisInput, type AnalysisOutput, confirmedOnly, guardAnalysis, neighbours, rankJobs } from "@air/core";
import { analyseCli, llmMode } from "@air/core/src/llm/claude-cli.js";
import { type Sql, analysisDone, analysisFailed, claimAnalysis, funnel, journeyOf, loadProfile, openJobs, waysOf, weeksOf } from "@air/db";

export type Analyse = (x: AnalysisInput) => Promise<AnalysisOutput>;
export async function analyst(): Promise<Analyse | undefined> {
  const mode = llmMode();
  if (mode === "none") return undefined;
  if (mode === "cli") return (x) => analyseCli(x);
  const { analyse } = await import("@air/core/src/llm/analysis.js");
  return (x) => analyse(x);
}

/** Everything we know that bears on the advice: confirmed facts, answers, the measured market, the search so far. */
export async function analysisInput(sql: Sql, userId: string, now = new Date()): Promise<AnalysisInput | null> {
  const [raw, j, ways, jobs, f] = await Promise.all([loadProfile(sql, userId), journeyOf(sql, userId), waysOf(sql, userId), openJobs(sql, { days: 30, now }), funnel(sql, userId, new Date(+now - 28 * 86_400_000), now)]);
  if (!raw || !j || !jobs.length || !raw.facts.some((x) => x.confirmed)) return null;
  const profile = confirmedOnly(raw), { own, others } = neighbours(profile, jobs, now, 5), best = rankJobs(profile, jobs, { now }).slice(0, 12);
  return {
    profile, need: j.need, own, others, jobs: best.map((x) => x.job), locale: ways.locale ?? "en",
    search: { sent: f.applied, answered: f.answered, talks: f.interviews, offers: f.offers },
    done: (await weeksOf(sql, j)).filter((w) => w.note).map((w) => ({ step: w.step, note: w.note! })),
  };
}

/** One person at a time. What can't be grounded counts as a failed try, and the page keeps its rule-based advice. */
export async function analyseNext(sql: Sql, run: Analyse, log: (...a: unknown[]) => void = () => {}): Promise<"none" | "done" | "failed"> {
  const a = await claimAnalysis(sql);
  if (!a) return "none";
  try {
    const x = await analysisInput(sql, a.userId);
    // The person withdrew the facts or there are no jobs yet: asking Claude again would not help.
    if (!x) { await analysisFailed(sql, a.id, a.attempts, "nothing to analyse", true); return "failed"; }
    const { analysis, dropped } = guardAnalysis(x, await run(x));
    // Names of the dropped parts only: the texts are about a person.
    log("analysis", a.id, analysis ? "ok" : "too little left", { dropped });
    if (!analysis) throw new Error(`Too little left after the check: ${dropped.join(", ")}`);
    await analysisDone(sql, a.id, analysis);
    return "done";
  } catch (e) {
    await analysisFailed(sql, a.id, a.attempts, e instanceof Error ? `${e.name}: ${e.message.split("\n")[0]!.slice(0, 200)}` : "unknown error");
    log("analysis failed", a.id, `attempt ${a.attempts}`, e instanceof Error ? e.name : "");
    return "failed";
  }
}
