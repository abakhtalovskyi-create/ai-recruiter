import { LEVEL, seniorityFromTitle, yearsAsked } from "../profile/seniority.js";
import { titleFits } from "../score/fits.js";
import type { T } from "../i18n/t.js";
import type { Job, ProofProfile, Seniority } from "../types.js";

export interface LevelView {
  level?: Seniority;
  years?: number;
  /** Jobs in the person's roles, by level read from the title. */
  byLevel: { level: Seniority; jobs: number; medianYears?: number }[];
  /** One level up, when the person's years already meet what most of those jobs ask. */
  stretch?: { level: Seniority; jobs: number; medianYears: number };
}

const ORDER: Seniority[] = ["junior", "mid", "senior", "lead"];
const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};

/**
 * How the person's level sits against the market for their roles: where the jobs
 * are, how many years each level asks for, and whether a step up is realistic.
 */
export function levelView(p: ProofProfile, jobs: Job[], now: Date, windowDays = 30): LevelView {
  const since = now.getTime() - windowDays * 86_400_000;
  const mine = jobs.filter((j) => titleFits(p, j) && (!(j.publishedAt ?? j.firstSeenAt) || Date.parse((j.publishedAt ?? j.firstSeenAt)!) >= since));
  const byLevel = ORDER.map((level) => {
    const at = mine.filter((j) => seniorityFromTitle(j.title) === level);
    const ys = at.map((j) => (j.signals?.monthsExperience ? Math.round(j.signals.monthsExperience / 12) : yearsAsked(j.description))).filter((y): y is number => y != null);
    return { level, jobs: at.length, medianYears: median(ys) };
  }).filter((x) => x.jobs > 0);

  let stretch: LevelView["stretch"];
  if (p.seniority && p.yearsExperience != null) {
    const next = ORDER.find((l) => LEVEL[l] > LEVEL[p.seniority!]);
    const row = byLevel.find((x) => x.level === next);
    if (row?.medianYears != null && p.yearsExperience >= row.medianYears && row.jobs >= 3)
      stretch = { level: row.level, jobs: row.jobs, medianYears: row.medianYears };
  }
  return { level: p.seniority, years: p.yearsExperience, byLevel, stretch };
}

const NAME: Record<string, string> = { junior: "junior", mid: "middle", senior: "senior", lead: "lead" };

export function levelSection(t: T, v: LevelView): string[] {
  if (!v.byLevel.length) return [];
  const L = [t("## Your level on the market"), ""];
  const parts = v.byLevel.map((x) => `${NAME[x.level]}: ${x.jobs}${x.medianYears != null ? t(" (they usually ask for {medianYears}+ years)", { medianYears: x.medianYears }) : ""}`);
  L.push(t("- Jobs for your roles by level: {parts}.", { parts: parts.join("; ") }));
  if (v.level && v.years != null) L.push(t("- Your CV reads as {level}, {years} years of experience.", { level: NAME[v.level] ?? v.level, years: v.years }));
  if (v.stretch) {
    L.push(t("- By years you already qualify for {level}: there are {jobs} jobs, and they usually ask for {medianYears}+ years. ", { level: NAME[v.stretch.level]!, jobs: v.stretch.jobs, medianYears: v.stretch.medianYears }) +
      t("To be seen at that level, show independence in your CV: which decisions were yours, who you help grow, what changed the product."));
  }
  const own = v.byLevel.find((x) => x.level === v.level);
  const up = v.byLevel.find((x) => v.level && LEVEL[x.level] > LEVEL[v.level]);
  if (!v.stretch && own && up && up.jobs >= 2 * own.jobs && up.medianYears != null && v.years != null) {
    const gap = Math.max(0, Math.round((up.medianYears - v.years) * 10) / 10);
    L.push(t("- Most jobs are for {level} ({jobs} against {jobs2} for {level2}). ", { level: NAME[up.level]!, jobs: up.jobs, jobs2: own.jobs, level2: NAME[own.level]! }) +
      (gap > 0 ? t("You are about {gap} years short of the usual requirement. ", { gap }) : "") +
      t("So it matters that your CV shows decisions of your own and results in numbers: that gets you considered at this level sooner."));
  }
  L.push("");
  return L;
}
