import type { Job, ProofProfile } from "./types.js";
import { type GhostScore, ghostScore } from "./score/ghost.js";
import { type MatchResult, match } from "./score/match.js";
import { type T, msg } from "./i18n/t.js";
import { replyLevel, lightBy, replyLine } from "./verdict.js";
import { skillName } from "./report/person.js";
import { type Preferences, preferenceAdjust } from "./score/feedback.js";

export interface DigestItem {
  job: Job;
  match: MatchResult;
  ghost: GhostScore;
}

const RESPONSE_BONUS: Record<string, number> = { "Very high": 8, High: 5, Medium: 0, Low: -6 };
/** For boards without reply data: a vacancy that has just opened is worth more than an old one. */
const FRESH_BONUS = { 3: 4, 2: 0, 1: -6, 0: 0 } as const;

/**
 * Every job worth showing to one person, best first: eligible, not likely ghost,
 * not from a company they refused. Ranked by fit, nudged by past choices, by how
 * actively the recruiter answers and by competition.
 */
export function rankJobs(p: ProofProfile, jobs: Job[], opts: { now: Date; prefs?: Preferences }): DigestItem[] {
  const out: { x: DigestItem; rank: number }[] = [];
  for (const job of jobs) {
    const adj = opts.prefs ? preferenceAdjust(opts.prefs, job) : 0;
    if (adj === null) continue;
    const m = match(p, job, { quick: true });
    if (!m.eligible) continue;
    const ghost = ghostScore(job, { now: opts.now });
    if (ghost.band === "high") continue;
    const s = job.signals ?? {}, apps = s.applications30d;
    const rank = m.score + adj + (lightBy(job) === "fresh" ? FRESH_BONUS[replyLevel(job, opts.now.getTime())] : RESPONSE_BONUS[s.responseActivity ?? ""] ?? 0) + (apps == null ? 0 : apps < 30 ? 4 : apps > 150 ? -4 : 0);
    out.push({ x: { job, match: m, ghost }, rank });
  }
  return out.sort((a, b) => b.rank - a.rank).map((o) => o.x);
}

/**
 * Today's few jobs for one person: ranked, not shown before, found recently.
 * Fewer good ones beat many weak ones: we stop at `max`, and send nothing rather
 * than pad with weak matches.
 */
export function pickDigest(
  p: ProofProfile,
  jobs: Job[],
  opts: { now: Date; shown: Set<string>; max?: number; minScore?: number; freshDays?: number; prefs?: Preferences },
): DigestItem[] {
  const minScore = opts.minScore ?? 55;
  const since = opts.now.getTime() - (opts.freshDays ?? 3) * 86_400_000;
  const fresh = (j: Job) => {
    const d = j.firstSeenAt ?? j.publishedAt;
    return !d || Date.parse(d) >= since;
  };
  return rankJobs(p, jobs.filter((j) => !opts.shown.has(j.id) && fresh(j)), opts)
    .filter((x) => x.match.score >= minScore)
    .slice(0, opts.max ?? 10);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const RESPONSE: Record<string, string> = { "Very high": msg("very actively"), High: msg("actively"), Medium: msg("moderately"), Low: msg("rarely") };

/** One Telegram message (HTML parse mode) per job: short, with the reason and the gap. */
export function digestCard(t: T, x: DigestItem): string {
  const s = x.job.signals ?? {}, name = (k: string) => skillName(t, k);
  const lines = [`<b>${esc(x.job.title)}</b>`, esc(x.job.company)];
  const facts: string[] = s.responseActivity ? [t("the recruiter answers {x}", { x: t(RESPONSE[s.responseActivity] ?? esc(s.responseActivity)) })] : lightBy(x.job) === "fresh" ? [esc(replyLine(t, x.job))] : [];
  if (s.applications30d != null) facts.push(t("{x, plural, one{# application} other{# applications}}", { x: s.applications30d }));
  if (x.job.salary?.min || x.job.salary?.max) {
    const m = (v?: number) => (v ? `$${Math.round(v / 12).toLocaleString("en-US")}` : "");
    facts.push([m(x.job.salary.min), m(x.job.salary.max)].filter(Boolean).join("–") + t("/mo"));
  }
  lines.push(facts.join(" · "));
  if (x.match.matched.length) lines.push(t("You have: {name}", { name: esc(x.match.matched.slice(0, 5).map(name).join(", ")) }));
  if (x.match.missing.length) lines.push(t("Missing: {name}", { name: esc(x.match.missing.slice(0, 3).map(name).join(", ")) }));
  lines.push(t("<a href=\"{url}\">Open the job</a>", { url: esc(x.job.url) }));
  return lines.join("\n");
}

export function digestIntro(t: T, n: number, span: "day" | "week" = "day"): string {
  if (!n) return t("No new jobs that fit you well today. Better to skip a day than to apply anywhere.");
  return t("{day}: {n, plural, one{# job} other{# jobs}} for you. Press “Applying” or “Not for me”, and the next lists will be closer.", { day: span === "day" ? t("Today") : t("This week"), n });
}
