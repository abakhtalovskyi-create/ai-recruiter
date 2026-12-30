import { LEVEL, seniorityFromTitle, yearsAsked } from "../profile/seniority.js";
import { titleFits } from "../score/match.js";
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

const UA: Record<string, string> = { junior: "junior", mid: "middle", senior: "senior", lead: "lead" };

export function levelSection(v: LevelView): string[] {
  if (!v.byLevel.length) return [];
  const L = ["## Твій рівень на ринку", ""];
  const parts = v.byLevel.map((x) => `${UA[x.level]}: ${x.jobs}${x.medianYears != null ? ` (зазвичай просять ${x.medianYears}+ р.)` : ""}`);
  L.push(`- Вакансії твоїх ролей за рівнем: ${parts.join("; ")}.`);
  if (v.level && v.years != null) L.push(`- У резюме ти читаєшся як ${UA[v.level] ?? v.level}, ${v.years} р. досвіду.`);
  if (v.stretch) {
    L.push(`- За роками ти вже проходиш на ${UA[v.stretch.level]}: там ${v.stretch.jobs} вакансій, а просять зазвичай ${v.stretch.medianYears}+ р. ` +
      "Щоб тебе сприймали на цьому рівні, додай у резюме докази самостійності: які рішення були твоїми, кому допомагаєш рости, що вплинуло на продукт.");
  }
  const own = v.byLevel.find((x) => x.level === v.level);
  const up = v.byLevel.find((x) => v.level && LEVEL[x.level] > LEVEL[v.level]);
  if (!v.stretch && own && up && up.jobs >= 2 * own.jobs && up.medianYears != null && v.years != null) {
    const gap = Math.max(0, Math.round((up.medianYears - v.years) * 10) / 10);
    L.push(`- Найбільше вакансій для ${UA[up.level]} (${up.jobs} проти ${own.jobs} для ${UA[own.level]}). ` +
      (gap > 0 ? `До типової вимоги бракує близько ${gap} р. ` : "") +
      "Тому важливо, щоб у резюме було видно самостійні рішення і результат у цифрах: так тебе швидше почнуть розглядати на цьому рівні.");
  }
  L.push("");
  return L;
}
