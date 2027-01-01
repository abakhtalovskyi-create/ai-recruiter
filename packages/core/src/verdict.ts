import { OLD_DAYS, evergreen } from "./score/ghost.js";
import type { GhostScore } from "./score/ghost.js";
import type { MatchResult } from "./score/match.js";
import { type T, msg } from "./i18n/t.js";
import type { Job } from "./types.js";

/**
 * The light in a vacancy's window: 3 lit, 2 behind curtains, 1 dark, 0 blinds (we know nothing).
 * Where the board shows how often the recruiter answers, the light is that. Where it does not,
 * as on companies' own career pages, the light is how recently the vacancy opened. A band, not a
 * made-up probability, and the words next to it always say which of the two it is.
 */
export type ReplyLevel = 0 | 1 | 2 | 3;
export type LightBy = "replies" | "fresh";
const LEVELS: Record<string, ReplyLevel> = { "very high": 3, high: 3, medium: 2, low: 1, "very low": 1 };
/** Up to this many days after opening, people are still being picked. */
export const FRESH_DAYS = 14;
const DAY = 86_400_000;
type Seen = Pick<Job, "signals"> & Partial<Pick<Job, "source" | "publishedAt" | "title" | "description">>;

/** Boards that show how recruiters answer. Everywhere else the age of the vacancy speaks. */
export const showsReplies = (source?: string): boolean => !source || source === "djinni";
export const lightBy = (job: Seen): LightBy => (job.signals?.responseActivity || showsReplies(job.source) ? "replies" : "fresh");
export const levelOf = (activity?: string | null): ReplyLevel => LEVELS[activity?.toLowerCase() ?? ""] ?? 0;
export const levelByAge = (days: number | null): ReplyLevel => (days == null ? 0 : days <= FRESH_DAYS ? 3 : days <= OLD_DAYS ? 2 : 1);

/** Whole days since the vacancy opened, when the board says when it did. */
export function openDays(job: Seen, now = Date.now()): number | null {
  const at = Date.parse(job.publishedAt ?? "");
  return Number.isNaN(at) ? null : Math.max(0, Math.floor((now - at) / DAY));
}
export function replyLevel(job: Seen, now?: number): ReplyLevel {
  if (lightBy(job) === "replies") return levelOf(job.signals?.responseActivity);
  return evergreen(job) ? 1 : levelByAge(openDays(job, now));
}

const LIGHT_TEXT: Record<LightBy, Record<ReplyLevel, string>> = {
  replies: { 3: msg("They answer actively"), 2: msg("They don’t answer everyone"), 1: msg("They rarely answer"), 0: msg("No reply data yet") },
  fresh: { 3: msg("Just opened"), 2: msg("Open for a while"), 1: msg("Open for too long"), 0: msg("Opening date unknown") },
};
/** The same four lights when both kinds of windows stand together, as on the street. */
export const LIGHT_NAME: Record<ReplyLevel, string> = { 3: msg("The light is on"), 2: msg("Light behind the curtains"), 1: msg("Dark"), 0: msg("Blinds down, we don’t know") };
export const lightText = (t: T, level: ReplyLevel, by: LightBy = "replies"): string => t(LIGHT_TEXT[by][level]);

/** Enough applicants that a plain text gets lost. */
export const CROWD = 150;
/** Fit from which it makes sense to spend an evening on the application. */
export const GOOD_FIT = 65;

const apps = (t: T, n: number) => t("{n, plural, one{# application} other{# applications}} in 30 days", { n });

/** Days since the recruiter last answered anybody, when the board shows it. */
export function silentDays(job: Pick<Job, "signals">, now = Date.now()): number | null {
  const at = Date.parse(job.signals?.lastRespondedAt ?? "");
  return Number.isNaN(at) ? null : Math.max(0, Math.floor((now - at) / DAY));
}
/** They answer few people, but somebody did get an answer within a week: the vacancy is alive. */
const alive = (job: Pick<Job, "signals">, now?: number) => { const d = silentDays(job, now); return d != null && d <= 7; };

/** One line about the vacancy itself: is anybody there, and how many people are ahead of you. */
export function replyLine(t: T, job: Seen, now?: number): string {
  const level = replyLevel(job, now);
  if (lightBy(job) === "fresh") {
    const n = openDays(job, now);
    if (n == null) return lightText(t, 0, "fresh");
    if (evergreen(job)) return t("They collect CVs for later, this is not a particular job");
    if (level === 3) return n === 0 ? t("Opened today") : t("Opened {n, plural, one{# day} other{# days}} ago", { n });
    return level === 2 ? t("Open for {n, plural, one{# day} other{# days}}", { n }) : t("Open for {n, plural, one{# day} other{# days}}, probably forgotten", { n });
  }
  const n = job.signals?.applications30d, d = silentDays(job, now);
  if (level === 1 && alive(job, now)) return t("They rarely answer, but somebody got a reply this week{n}", { n: n == null ? "" : `, ${apps(t, n)}` });
  if (level === 0 && d != null) return t("No rating yet, last reply {d}{n}", { d: d === 0 ? t("today") : t("{d, plural, one{# day} other{# days}} ago", { d }), n: n == null ? "" : `, ${apps(t, n)}` });
  if (n == null) return lightText(t, level);
  if (level === 3 && n < 30) return n ? t("They answer actively, only {n}", { n: apps(t, n) }) : t("They answer actively, nobody has applied yet");
  if (level === 3 && n > CROWD) return t("They answer actively, but there is a crowd: {n}", { n: apps(t, n) });
  return `${lightText(t, level)}, ${apps(t, n)}`;
}

export type Tier = "start" | "good" | "maybe";
/** Texts for t(). */
export const TIER_TEXT: Record<Tier, { title: string; hint: string }> = {
  start: { title: msg("Start with these"), hint: msg("you fit, and the light is on") },
  good: { title: msg("You fit"), hint: msg("but the light is weaker, or the queue is long") },
  maybe: { title: msg("Worth a try"), hint: msg("you meet part of the requirements") },
};

export function tier(job: Seen, m: Pick<MatchResult, "score">): Tier {
  if (m.score < GOOD_FIT) return "maybe";
  return replyLevel(job) === 3 && (job.signals?.applications30d ?? 0) <= CROWD ? "start" : "good";
}

export const TIER_ORDER: Tier[] = ["start", "good", "maybe"];

/** The advice on top of a vacancy: what to do and why, in one sentence. */
export function advice(t: T, job: Seen, m: Pick<MatchResult, "score" | "eligible">, ghost?: Pick<GhostScore, "band">, now?: number): string {
  const level = replyLevel(job, now), fits = m.score >= GOOD_FIT, crowded = (job.signals?.applications30d ?? 0) > CROWD;
  if (!m.eligible) return t("Doesn’t meet your conditions");
  if (ghost?.band === "high") return t("It looks like nobody is being hired here");
  if (lightBy(job) === "fresh") {
    if (fits) return level === 3 ? t("You fit, and it opened recently: apply now") : level === 1 ? t("You fit, but it has been open for too long") : t("You fit, worth a try");
    return level === 3 ? t("Just opened, but you fit only partly") : t("There are better ones");
  }
  if (fits) return level === 3 ? (crowded ? t("You fit, but you’ll have to stand out") : t("Apply, they answer here"))
    : level === 1 ? (alive(job, now) ? t("You fit, but they don’t answer everyone") : t("You fit, but they rarely answer here")) : t("You fit, worth a try");
  return level === 3 ? t("They answer, but you fit only partly") : t("There are better ones");
}

/** What is missing, said only as far as we could read the description. */
export function fitLine(t: T, m: Pick<MatchResult, "matched" | "missing" | "read">, name: (k: string) => string): string {
  if (!m.read) return t("Read the requirements in the description, we couldn’t list them");
  if (m.missing.length) return t("Missing: {name}", { name: m.missing.slice(0, 3).map(name).join(", ") });
  const n = m.matched.length;
  return n === 1 ? t("You have the skill they ask for: {matched}", { matched: name(m.matched[0]!) }) : t("You have all {n, plural, one{# skill} other{# skills}} we found in the description", { n });
}

/** A short follow-up after silence, in the language of the application. Polite, no pressure, nothing about the person beyond it. */
export function followUp(t: T, a: { title: string; days: number }): string {
  const weeks = Math.max(1, Math.round(a.days / 7));
  return t("Hello! I’m writing about my application for the {title} role, which you’ve had for {weeks} now. Is the role still open? I’m happy to answer questions or send examples of my work.", { title: a.title, weeks: weeks === 1 ? t("a week") : t("{weeks, plural, one{# week} other{# weeks}}", { weeks }) });
}
