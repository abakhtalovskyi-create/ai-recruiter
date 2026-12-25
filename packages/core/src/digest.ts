import type { Job, ProofProfile } from "./types.js";
import { type GhostScore, ghostScore } from "./score/ghost.js";
import { type MatchResult, match } from "./score/match.js";
import { skillName } from "./report/person.js";
import { type Preferences, preferenceAdjust } from "./score/feedback.js";

export interface DigestItem {
  job: Job;
  match: MatchResult;
  ghost: GhostScore;
}

const RESPONSE_BONUS: Record<string, number> = { "Very high": 8, High: 5, Medium: 0, Low: -6 };

/**
 * Today's few jobs for one person: eligible, not likely ghost, not shown before,
 * found recently. Ranked by fit, nudged by how actively the recruiter answers and
 * by competition. Fewer good ones beat many weak ones: we stop at `max`, and send
 * nothing rather than pad with weak matches.
 */
export function pickDigest(
  p: ProofProfile,
  jobs: Job[],
  opts: { now: Date; shown: Set<string>; max?: number; minScore?: number; freshDays?: number; prefs?: Preferences },
): DigestItem[] {
  const max = opts.max ?? 10, minScore = opts.minScore ?? 55, freshDays = opts.freshDays ?? 3;
  const since = opts.now.getTime() - freshDays * 86_400_000;
  const fresh = (j: Job) => {
    const d = j.firstSeenAt ?? j.publishedAt;
    return !d || Date.parse(d) >= since;
  };
  const adj = (j: Job) => (opts.prefs ? preferenceAdjust(opts.prefs, j) : 0);
  const rank = (x: DigestItem) => {
    const s = x.job.signals ?? {};
    const apps = s.applications30d;
    return x.match.score + (adj(x.job) ?? 0) + (RESPONSE_BONUS[s.responseActivity ?? ""] ?? 0) + (apps == null ? 0 : apps < 30 ? 4 : apps > 150 ? -4 : 0);
  };
  return jobs
    .filter((j) => !opts.shown.has(j.id) && fresh(j) && adj(j) !== null)
    .map((job) => ({ job, match: match(p, job), ghost: ghostScore(job, { now: opts.now }) }))
    .filter((x) => x.match.eligible && x.match.score >= minScore && x.ghost.band !== "high")
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, max);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const RESPONSE_UA: Record<string, string> = { "Very high": "дуже активно", High: "активно", Medium: "середньо", Low: "рідко" };

/** One Telegram message (HTML parse mode) per job: short, with the reason and the gap. */
export function digestCard(x: DigestItem): string {
  const s = x.job.signals ?? {};
  const lines = [`<b>${esc(x.job.title)}</b>`, esc(x.job.company)];
  const facts: string[] = [`збіг ${x.match.score}`];
  if (s.responseActivity) facts.push(`рекрутер відповідає ${RESPONSE_UA[s.responseActivity] ?? esc(s.responseActivity)}`);
  if (s.applications30d != null) facts.push(`${s.applications30d} відгуків`);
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

export function digestIntro(n: number): string {
  if (!n) return "Сьогодні нових вакансій, які тобі добре підходять, немає. Краще пропустити день, ніж подаватися абикуди.";
  return `Сьогодні ${n} ${n === 1 ? "вакансія" : n < 5 ? "вакансії" : "вакансій"} під тебе. Натисни «Подаюсь» або «Не те», так наступні добірки будуть точнішими.`;
}
