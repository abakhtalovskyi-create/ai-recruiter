import type { T } from "../i18n/t.js";
import type { Job } from "../types.js";

/**
 * Ghost-job risk: how likely a posting is not a real, open, being-worked hire.
 * Rule-based and explainable on purpose — every point added carries a code, and
 * signalText() says it to the user. Weights are a starting guess to be fitted on outcome data (M7 log).
 */
export interface GhostSignal {
  code: string;
  points: number;
  /** Days or times, for the sentence. */
  n?: number;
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

/** A vacancy that only collects CVs for later. */
export const evergreen = (j: Partial<Pick<Job, "title" | "description">>): boolean => EVERGREEN.test(`${j.title ?? ""}\n${j.description ?? ""}`);
const EVERGREEN = /\b(talent (pool|community|network)|future opportunit|general application|evergreen|always (be )?hiring|express(ing)? interest|pipeline for future)\b/i;

/** What a signal means, in the reader's language. */
export function signalText(t: T, s: GhostSignal): string {
  const n = s.n ?? 0;
  switch (s.code) {
    case "age_90": case "age_45": case "age_30": return t("Posted {n, plural, one{# day} other{# days}} ago", { n });
    case "reposted": return t("Reposted {n, plural, one{# time} other{# times}}", { n });
    case "reposted_once": return t("Posted before and put up again");
    case "evergreen": return t("Looks like they collect CVs for later, not for a particular job");
    case "no_salary_where_required": return t("No salary shown, though pay rules there usually ask for it");
    case "thin_description": return t("A very short description");
    case "bumped": return t("Open for {n, plural, one{# day} other{# days}} and raised again and again. They may be slow to hire", { n });
    case "agency": return t("Posted by a recruiting agency, the employer is not named");
    case "slow_responses": return t("The recruiter rarely answers applications");
    case "fast_responses": return t("The recruiter answers often and fast");
    case "silent": return t("The recruiter has been silent for {n, plural, one{# day} other{# days}}", { n });
    case "confirmed_hires": return t("The company has confirmed hires on this board");
    case "huge_board": return t("The company keeps a very large number of openings");
    default: return "";
  }
}
/** Days after which a posting starts to look forgotten, and a recruiter silent. The page that explains our method reads them from here. */
export const OLD_DAYS = 45, SILENT_DAYS = 21;
const days = (from: string | undefined, now: Date) =>
  from ? Math.floor((now.getTime() - new Date(from).getTime()) / 86_400_000) : undefined;

export function ghostScore(job: Job, ctx: GhostContext): GhostScore {
  const s: GhostSignal[] = [];
  const age = days(job.publishedAt ?? job.firstSeenAt, ctx.now);

  if (age !== undefined) {
    if (age > 90) s.push({ code: "age_90", points: 35, n: age });
    else if (age > OLD_DAYS) s.push({ code: "age_45", points: 20, n: age });
    else if (age > 30) s.push({ code: "age_30", points: 8, n: age });
  }
  if ((ctx.repostCount ?? 0) >= 2) s.push({ code: "reposted", points: 25, n: ctx.repostCount });
  else if (ctx.repostCount === 1) s.push({ code: "reposted_once", points: 10 });

  if (evergreen(job))
    s.push({ code: "evergreen", points: 30 });

  const where = job.locations.join(" ");
  if (!job.salary && PAY_TRANSPARENCY.some((re) => re.test(where)))
    s.push({ code: "no_salary_where_required", points: 15 });

  if (job.description.length < 600) s.push({ code: "thin_description", points: 10 });

  const sig = job.signals;
  const bumped = days(sig?.bumpedAt, ctx.now);
  if (age !== undefined && bumped !== undefined && age - bumped > 30)
    s.push({ code: "bumped", points: 10, n: age });
  if (sig?.agency) s.push({ code: "agency", points: 5 });
  const act = sig?.responseActivity?.toLowerCase();
  if (act === "low" || act === "very low") s.push({ code: "slow_responses", points: 15 });
  if (act === "very high") s.push({ code: "fast_responses", points: -10 });
  const silent = days(sig?.lastRespondedAt, ctx.now);
  if (silent !== undefined && silent > SILENT_DAYS) s.push({ code: "silent", points: 15, n: silent });
  if (sig?.confirmedHires) s.push({ code: "confirmed_hires", points: -15 });

  if ((ctx.boardOpenCount ?? 0) > 400) s.push({ code: "huge_board", points: 5 });

  const score = Math.max(0, Math.min(100, s.reduce((a, x) => a + x.points, 0)));
  return { score, band: score >= 50 ? "high" : score >= 25 ? "medium" : "low", signals: s };
}
