import { msg } from "../i18n/t.js";
import { normalise } from "../text.js";
import type { Job } from "../types.js";
import { seniorityFromTitle } from "../profile/seniority.js";

/** Why a person said "not for me". Short codes so they fit Telegram callback data. */
export const SKIP_REASONS = {
  role: msg("Wrong role"),
  level: msg("Not my level"),
  company: msg("Not this company"),
  format: msg("Format or place"),
  salary: msg("Pay is too low"),
  other: msg("Something else"),
} as const;
export type SkipReason = keyof typeof SKIP_REASONS;

export interface Decision { job: Pick<Job, "company" | "title" | "workplace" | "salary">; decision: "apply" | "skip" | "save"; reason?: string | null }

/**
 * What a person's past choices teach us, as score adjustments for new jobs.
 * Rule-based and visible: a skipped company is never shown again; a skipped
 * level is pushed down; words from applied titles pull up, words that only
 * appear in role-skips push down.
 */
export interface Preferences {
  blockedCompanies: Set<string>;
  levelPenalty: Map<string, number>;
  wordBonus: Map<string, number>;
}

const words = (title: string) => normalise(title).split(/[^a-zа-яіїєґ0-9+#.]+/i).filter((w) => w.length > 2);

export function learnPreferences(ds: Decision[]): Preferences {
  const blockedCompanies = new Set<string>(), levelPenalty = new Map<string, number>(), wordBonus = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, d: number) => m.set(k, (m.get(k) ?? 0) + d);
  for (const d of ds) {
    if (d.decision === "apply" || d.decision === "save") for (const w of words(d.job.title)) bump(wordBonus, w, 2);
    if (d.decision !== "skip") continue;
    if (d.reason === "company") blockedCompanies.add(normalise(d.job.company));
    if (d.reason === "level") { const l = seniorityFromTitle(d.job.title); if (l) bump(levelPenalty, l, 6); }
    if (d.reason === "role") for (const w of words(d.job.title)) bump(wordBonus, w, -3);
  }
  return { blockedCompanies, levelPenalty, wordBonus };
}

/** Score change for a job (clamped to ±15), or null when the job must not be shown at all. */
export function preferenceAdjust(prefs: Preferences, job: Pick<Job, "company" | "title">): number | null {
  if (prefs.blockedCompanies.has(normalise(job.company))) return null;
  let d = 0;
  const l = seniorityFromTitle(job.title);
  if (l) d -= prefs.levelPenalty.get(l) ?? 0;
  for (const w of new Set(words(job.title))) d += prefs.wordBonus.get(w) ?? 0;
  return Math.max(-15, Math.min(15, d));
}
