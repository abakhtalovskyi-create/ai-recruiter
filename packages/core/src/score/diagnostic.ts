import type { Job, ProofProfile } from "../types.js";
import { type GhostContext, ghostScore } from "./ghost.js";
import { type Blocker, type MatchResult, match } from "./match.js";

/**
 * The free diagnostic (M2): what the market looks like for this person right now,
 * before they pay. Numbers come only from postings we actually crawled.
 */
export interface Diagnostic {
  windowDays: number;
  /** Postings in the window we looked at. */
  scanned: number;
  /** Fit the hard filters (role, format, work authorisation, level, salary floor). */
  eligible: number;
  /** Eligible, score ≥ strongAt and low/medium ghost risk. */
  strong: number;
  /** Share of eligible postings flagged high ghost risk. */
  ghostShare: number;
  salary?: { currency: string; p25: number; median: number; p75: number; sample: number };
  /** Skills most often required by eligible jobs that the profile lacks. */
  topGaps: { skill: string; jobs: number }[];
  /** Skills the profile claims, the market asks for, and no proof exists for. */
  proveNext: { skill: string; jobs: number }[];
  /** Median applications per eligible posting in the last 30 days, where the board shows it. */
  competition?: { medianApplications30d: number; sample: number };
  /** Why the rest were filtered out, most common first. */
  blockers: { reason: Blocker; jobs: number }[];
  best: { job: Job; match: MatchResult; ghost: number }[];
}

const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return Math.round(s[lo]! + (s[hi]! - s[lo]!) * (pos - lo));
};

const countBy = (items: string[]) => {
  const m = new Map<string, number>();
  for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

export function diagnose(
  profile: ProofProfile,
  jobs: Job[],
  opts: { now: Date; windowDays?: number; strongAt?: number; ghostCtx?: (j: Job) => Partial<GhostContext>; top?: number },
): Diagnostic {
  const windowDays = opts.windowDays ?? 30;
  const strongAt = opts.strongAt ?? 70;
  const since = opts.now.getTime() - windowDays * 86_400_000;
  const inWindow = jobs.filter((j) => {
    const d = j.publishedAt ?? j.firstSeenAt;
    return !d || new Date(d).getTime() >= since;
  });

  const rows = inWindow.map((job) => ({
    job,
    match: match(profile, job),
  }));
  const eligible = rows.filter((r) => r.match.eligible).map((r) => ({ ...r, ghost: ghostScore(r.job, { now: opts.now, ...opts.ghostCtx?.(r.job) }) }));
  const strong = eligible.filter((r) => r.match.score >= strongAt && r.ghost.band !== "high");

  const cur = profile.salaryFloor?.currency ?? "USD";
  const mids = eligible
    .map((r) => r.job.salary)
    .filter((s) => s?.currency === cur && (s.min || s.max))
    .map((s) => (s!.min && s!.max ? (s!.min + s!.max) / 2 : (s!.min ?? s!.max)!));

  return {
    windowDays,
    scanned: inWindow.length,
    eligible: eligible.length,
    strong: strong.length,
    ghostShare: eligible.length ? +(eligible.filter((r) => r.ghost.band === "high").length / eligible.length).toFixed(2) : 0,
    salary: mids.length >= 5 ? { currency: cur, p25: quantile(mids, 0.25), median: quantile(mids, 0.5), p75: quantile(mids, 0.75), sample: mids.length } : undefined,
    topGaps: countBy(eligible.flatMap((r) => r.match.missing)).slice(0, 5).map(([skill, n]) => ({ skill, jobs: n })),
    proveNext: countBy(eligible.flatMap((r) => r.match.unproven)).slice(0, 5).map(([skill, n]) => ({ skill, jobs: n })),
    competition: ((xs) => (xs.length >= 5 ? { medianApplications30d: quantile(xs, 0.5), sample: xs.length } : undefined))(
      eligible.map((r) => r.job.signals?.applications30d).filter((x): x is number => typeof x === "number"),
    ),
    blockers: countBy(rows.flatMap((r) => r.match.blockers.map((b) => b.kind))).map(([reason, n]) => ({ reason: reason as Blocker, jobs: n })),
    best: strong
      .sort((a, b) => b.match.score - a.match.score || a.ghost.score - b.ghost.score)
      .slice(0, opts.top ?? 10)
      .map((r) => ({ job: r.job, match: r.match, ghost: r.ghost.score })),
  };
}
