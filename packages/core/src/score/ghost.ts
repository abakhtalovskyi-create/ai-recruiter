import type { Job } from "../types.js";

/**
 * Ghost-job risk: how likely a posting is not a real, open, being-worked hire.
 * Rule-based and explainable on purpose — every point added carries a reason the
 * user sees. Weights are a starting guess to be fitted on outcome data (M7 log).
 */
export interface GhostSignal {
  code: string;
  points: number;
  reason: string;
}

export interface GhostScore {
  /** 0 = looks real, 100 = very likely ghost. */
  score: number;
  band: "low" | "medium" | "high";
  signals: GhostSignal[];
}

export interface GhostContext {
  now: Date;
  /** Times this company+title was seen before under a different posting id (reposts). */
  repostCount?: number;
  /** Open postings on the same board right now. */
  boardOpenCount?: number;
}

// US states and other places with salary-range-in-posting laws (as of 2026, non-exhaustive).
const PAY_TRANSPARENCY = [
  /\b(california|\bca\b|san francisco|los angeles|san diego|bay area)\b/i,
  /\b(new york|\bny\b|nyc|brooklyn)\b/i,
  /\b(washington|\bwa\b|seattle)\b/i,
  /\b(colorado|\bco\b|denver)\b/i,
  /\b(illinois|\bil\b|chicago)\b/i,
  /\b(massachusetts|\bma\b|boston)\b/i,
  /\b(maryland|hawaii|minnesota|vermont|new jersey)\b/i,
];

const EVERGREEN = /\b(talent (pool|community|network)|future opportunit|general application|evergreen|always (be )?hiring|express(ing)? interest|pipeline for future)\b/i;

const days = (from: string | undefined, now: Date) =>
  from ? Math.floor((now.getTime() - new Date(from).getTime()) / 86_400_000) : undefined;

export function ghostScore(job: Job, ctx: GhostContext): GhostScore {
  const s: GhostSignal[] = [];
  const age = days(job.publishedAt ?? job.firstSeenAt, ctx.now);

  if (age !== undefined) {
    if (age > 90) s.push({ code: "age_90", points: 35, reason: `Опубліковано ${age} днів тому` });
    else if (age > 45) s.push({ code: "age_45", points: 20, reason: `Опубліковано ${age} днів тому` });
    else if (age > 30) s.push({ code: "age_30", points: 8, reason: `Опубліковано ${age} днів тому` });
  }
  if ((ctx.repostCount ?? 0) >= 2) s.push({ code: "reposted", points: 25, reason: `Перевиставлялась ${ctx.repostCount} рази` });
  else if (ctx.repostCount === 1) s.push({ code: "reposted_once", points: 10, reason: "Перевиставлялась раніше" });

  if (EVERGREEN.test(`${job.title}\n${job.description}`))
    s.push({ code: "evergreen", points: 30, reason: "Схоже на збір резюме «на майбутнє», а не конкретну вакансію" });

  const where = job.locations.join(" ");
  if (!job.salary && PAY_TRANSPARENCY.some((re) => re.test(where)))
    s.push({ code: "no_salary_where_required", points: 15, reason: "Немає зарплати, хоча закон у цьому штаті її вимагає" });

  if (job.description.length < 600) s.push({ code: "thin_description", points: 10, reason: "Дуже короткий опис" });

  if ((ctx.boardOpenCount ?? 0) > 400) s.push({ code: "huge_board", points: 5, reason: "Компанія тримає дуже багато відкритих вакансій" });

  const score = Math.min(100, s.reduce((a, x) => a + x.points, 0));
  return { score, band: score >= 50 ? "high" : score >= 25 ? "medium" : "low", signals: s };
}
