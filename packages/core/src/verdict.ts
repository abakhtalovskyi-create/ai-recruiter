import { plural } from "./text.js";
import type { GhostScore } from "./score/ghost.js";
import type { MatchResult } from "./score/match.js";
import type { Job } from "./types.js";

/** How readily the recruiter answers: 3 often, 2 sometimes, 1 rarely, 0 no data. Bands, not a made-up probability. */
export type ReplyLevel = 0 | 1 | 2 | 3;
const LEVELS: Record<string, ReplyLevel> = { "very high": 3, high: 3, medium: 2, low: 1, "very low": 1 };
export const replyLevel = (job: Pick<Job, "signals">): ReplyLevel => LEVELS[job.signals?.responseActivity?.toLowerCase() ?? ""] ?? 0;

export const levelOf = (activity?: string | null): ReplyLevel => LEVELS[activity?.toLowerCase() ?? ""] ?? 0;

export const REPLY_TEXT: Record<ReplyLevel, string> = { 3: "Відповідають активно", 2: "Відповідають не всім", 1: "Відповідають рідко", 0: "Про відповіді ще немає даних" };

/** Enough applicants that a plain text gets lost. */
export const CROWD = 150;
/** Fit from which it makes sense to spend an evening on the application. */
export const GOOD_FIT = 65;

const apps = (n: number) => `${n} ${plural(n, "відгук", "відгуки", "відгуків")} за 30 днів`;

const DAY = 86_400_000;
/** Days since the recruiter last answered anybody, when the board shows it. */
export function silentDays(job: Pick<Job, "signals">, now = Date.now()): number | null {
  const t = Date.parse(job.signals?.lastRespondedAt ?? "");
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / DAY));
}
/** They answer few people, but somebody did get an answer within a week: the vacancy is alive. */
const alive = (job: Pick<Job, "signals">, now?: number) => { const d = silentDays(job, now); return d != null && d <= 7; };

/** One line about the vacancy itself: do they answer, and how many people are ahead of you. */
export function replyLine(job: Pick<Job, "signals">, now?: number): string {
  const level = replyLevel(job), n = job.signals?.applications30d, d = silentDays(job, now);
  if (level === 1 && alive(job, now)) return `Відповідають рідко, але цього тижня комусь відповіли${n == null ? "" : `, ${apps(n)}`}`;
  if (level === 0 && d != null) return `Оцінки ще немає, востаннє відповідали ${d === 0 ? "сьогодні" : `${d} ${plural(d, "день", "дні", "днів")} тому`}${n == null ? "" : `, ${apps(n)}`}`;
  if (n == null) return REPLY_TEXT[level];
  if (level === 3 && n < 30) return n ? `Відповідають активно, лише ${apps(n)}` : "Відповідають активно, ще жодного відгуку";
  if (level === 3 && n > CROWD) return `Відповідають активно, але конкуренція велика: ${apps(n)}`;
  return `${REPLY_TEXT[level]}, ${apps(n)}`;
}

export type Tier = "start" | "good" | "maybe";
export const TIER_TEXT: Record<Tier, { title: string; hint: string }> = {
  start: { title: "Почни з цих", hint: "підходиш, і рекрутер відповідає" },
  good: { title: "Підходиш", hint: "але відповідають рідше або черга довга" },
  maybe: { title: "Можна спробувати", hint: "збігається частина вимог" },
};

export function tier(job: Pick<Job, "signals">, m: Pick<MatchResult, "score">): Tier {
  if (m.score < GOOD_FIT) return "maybe";
  return replyLevel(job) === 3 && (job.signals?.applications30d ?? 0) <= CROWD ? "start" : "good";
}

export const TIER_ORDER: Tier[] = ["start", "good", "maybe"];

/** The advice on top of a vacancy: what to do and why, in one sentence. */
export function advice(job: Pick<Job, "signals">, m: Pick<MatchResult, "score" | "eligible">, ghost?: Pick<GhostScore, "band">, now?: number): string {
  const level = replyLevel(job), fits = m.score >= GOOD_FIT, crowded = (job.signals?.applications30d ?? 0) > CROWD;
  if (!m.eligible) return "Не проходить твої умови";
  if (ghost?.band === "high") return "Схоже, тут нікого не наймають";
  if (fits) return level === 3 ? (crowded ? "Підходиш, але треба виділитися" : "Подавайся, тут відповідають")
    : level === 1 ? (alive(job, now) ? "Підходиш, але відповідають не кожному" : "Підходиш, але тут рідко відповідають") : "Підходиш, варто спробувати";
  return level === 3 ? "Відповідають, але підходиш частково" : "Є кращі варіанти";
}

/** What is missing, said only as far as we could read the description. */
export function fitLine(m: Pick<MatchResult, "matched" | "missing" | "read">, name: (k: string) => string): string {
  if (!m.read) return "Вимоги прочитай в описі, ми не змогли їх виписати";
  if (m.missing.length) return `Бракує: ${m.missing.slice(0, 3).map(name).join(", ")}`;
  const n = m.matched.length;
  return n === 1 ? `Є навичка, яку просять: ${name(m.matched[0]!)}` : `Є всі ${n} ${plural(n, "навичка", "навички", "навичок")}, які ми знайшли в описі`;
}

/** A short follow-up after silence. Polite, no pressure, nothing about the person beyond the application itself. */
export function followUp(a: { title: string; days: number }): string {
  const weeks = Math.max(1, Math.round(a.days / 7));
  return `Добрий день! Пишу щодо мого відгуку на вакансію ${a.title}, він у вас уже ${weeks === 1 ? "тиждень" : `${weeks} ${plural(weeks, "тиждень", "тижні", "тижнів")}`}. Вакансія ще актуальна? Залюбки відповім на запитання або пришлю приклади роботи.`;
}
