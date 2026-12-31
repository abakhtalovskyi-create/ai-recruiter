import type { Job, ProofProfile } from "./types.js";
import { type GhostScore, ghostScore } from "./score/ghost.js";
import { type MatchResult, match } from "./score/match.js";
import { plural } from "./text.js";
import { skillName } from "./report/person.js";
import { type Preferences, preferenceAdjust } from "./score/feedback.js";

export interface DigestItem {
  job: Job;
  match: MatchResult;
  ghost: GhostScore;
}

const RESPONSE_BONUS: Record<string, number> = { "Very high": 8, High: 5, Medium: 0, Low: -6 };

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
    const m = match(p, job);
    if (!m.eligible) continue;
    const ghost = ghostScore(job, { now: opts.now });
    if (ghost.band === "high") continue;
    const s = job.signals ?? {}, apps = s.applications30d;
    const rank = m.score + adj + (RESPONSE_BONUS[s.responseActivity ?? ""] ?? 0) + (apps == null ? 0 : apps < 30 ? 4 : apps > 150 ? -4 : 0);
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

const RESPONSE_UA: Record<string, string> = { "Very high": "дуже активно", High: "активно", Medium: "середньо", Low: "рідко" };

/** One Telegram message (HTML parse mode) per job: short, with the reason and the gap. */
export function digestCard(x: DigestItem): string {
  const s = x.job.signals ?? {};
  const lines = [`<b>${esc(x.job.title)}</b>`, esc(x.job.company)];
  const facts: string[] = s.responseActivity ? [`рекрутер відповідає ${RESPONSE_UA[s.responseActivity] ?? esc(s.responseActivity)}`] : [];
  if (s.applications30d != null) facts.push(`${s.applications30d} ${plural(s.applications30d, "відгук", "відгуки", "відгуків")}`);
  if (x.job.salary?.min || x.job.salary?.max) {
    const m = (v?: number) => (v ? `$${Math.round(v / 12).toLocaleString("en-US")}` : "");
    facts.push([m(x.job.salary.min), m(x.job.salary.max)].filter(Boolean).join("–") + "/міс");
  }
  lines.push(facts.join(" · "));
  if (x.match.matched.length) lines.push(`Є в тебе: ${esc(x.match.matched.slice(0, 5).map(skillName).join(", "))}`);
  if (x.match.missing.length) lines.push(`Бракує: ${esc(x.match.missing.slice(0, 3).map(skillName).join(", "))}`);
  lines.push(`<a href="${esc(x.job.url)}">Відкрити вакансію</a>`);
  return lines.join("\n");
}

export function digestIntro(n: number, span: "day" | "week" = "day"): string {
  if (!n) return "Сьогодні нових вакансій, які тобі добре підходять, немає. Краще пропустити день, ніж подаватися абикуди.";
  return `${span === "day" ? "Сьогодні" : "За тиждень"} ${n} ${plural(n, "вакансія", "вакансії", "вакансій")} під тебе. Натисни «Подаюсь» або «Не те», так наступні добірки будуть точнішими.`;
}
