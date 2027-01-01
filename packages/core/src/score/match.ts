import { LEVEL, seniorityFromTitle, yearsAsked } from "../profile/seniority.js";
import { jobAsks } from "../profile/asks.js";
import { titleFits } from "./fits.js";
import { convert, countryName, isCountry, placeFits, readPlaces } from "../geo.js";
import { type T, msg } from "../i18n/t.js";
import type { Job, ProofProfile, Workplace } from "../types.js";

export interface MatchResult {
  jobId: string;
  /** 0–100. Only meaningful when `eligible`. */
  score: number;
  eligible: boolean;
  /** Hard blockers: why we would not show this job at all. */
  blockers: Block[];
  /** What the user has that the job asks for. */
  matched: string[];
  /** Required skills the profile lacks: the gap list for coaching. */
  missing: string[];
  /** Required skills the user claims but has no proof for yet. */
  unproven: string[];
  /** False when we found no skill we know in the description, so nothing was compared. */
  read: boolean;
}

/** Why a vacancy is out: which condition failed, and the values for the words. */
export type Blocker = "role" | "format" | "country" | "level" | "salary" | "english";
export interface Block { kind: Blocker; asks?: string; has?: string; places?: string[] }

const WORK: Partial<Record<Workplace, string>> = { remote: msg("remote"), hybrid: msg("hybrid"), onsite: msg("on site") };
export function blockText(t: T, b: Block): string {
  switch (b.kind) {
    case "role": return t("The role is not on your list");
    case "format": return t("The job is {where}", { where: t(WORK[b.asks as Workplace] ?? "") });
    case "country": return t("You need the right to work in: {places}", { places: (b.places ?? []).map((c) => (isCountry(c) ? countryName(c, t.tag) : t(c))).join(", ") });
    case "level": return t("The level, {asks}, is far from yours ({has})", { asks: b.asks ?? "", has: b.has ?? "" });
    case "salary": return t("The top of the range is {asks}, below your minimum", { asks: b.asks ?? "" });
    case "english": return t("English: they ask for {asks}, you have {has}", { asks: b.asks ?? "", has: b.has ?? "" });
  }
}

export function match(profile: ProofProfile, job: Job): MatchResult {
  const blockers: Block[] = [];

  if (!titleFits(profile, job)) blockers.push({ kind: "role" });

  if (job.workplace !== "unknown" && profile.workplaces.length && !profile.workplaces.includes(job.workplace))
    blockers.push({ kind: "format", asks: job.workplace });

  const at = readPlaces(job.locations);
  if (!placeFits(at, profile.workAuthorization)) blockers.push({ kind: "country", places: at.regions.length ? at.regions : at.countries.slice(0, 5) });

  const jobLevel = seniorityFromTitle(job.title);
  if (jobLevel && profile.seniority) {
    const gap = LEVEL[jobLevel] - LEVEL[profile.seniority];
    if (gap >= 2 || gap <= -2) blockers.push({ kind: "level", asks: jobLevel, has: profile.seniority });
  }

  const floor = profile.salaryFloor, top = job.salary?.max, cur = job.salary?.currency;
  if (floor && top && cur) {
    // Another currency is compared roughly, so only a clear gap counts.
    const want = cur === floor.currency ? floor.amount : (convert(floor.amount, floor.currency, cur) ?? 0) * 0.85;
    if (top < want) blockers.push({ kind: "salary", asks: new Intl.NumberFormat("en-GB", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(top) });
  }

  const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const asksEn = CEFR.indexOf((job.signals?.englishLevel ?? "").slice(0, 2).toUpperCase());
  const hasEn = CEFR.indexOf((profile.englishLevel ?? "").slice(0, 2).toUpperCase());
  let enPenalty = 0;
  if (asksEn >= 0 && hasEn >= 0) {
    if (asksEn - hasEn >= 2) blockers.push({ kind: "english", asks: CEFR[asksEn], has: CEFR[hasEn] });
    else if (asksEn - hasEn === 1) enPenalty = 8;
  }

  const { required, nice } = jobAsks(job);
  const have = new Map(profile.skills.map((s) => [s.key, s]));
  const matched = required.filter((k) => have.has(k));
  const missing = required.filter((k) => !have.has(k));
  const unproven = matched.filter((k) => (have.get(k)?.proof.length ?? 0) === 0);
  const niceHit = nice.filter((k) => have.has(k));

  // Skills: 60 points, proof bonus inside it. Nice-to-haves: 10. Level: 15. Years: 10. Salary known: 5.
  // Nothing recognised in the description: role, level and years decide, and the page says so. The start is
  // fixed so that a right role at the right level counts as a fit, and a proven match still stands above it.
  const reqShare = required.length ? matched.length / required.length : 0;
  const proofShare = matched.length ? (matched.length - unproven.length) / matched.length : 0;
  let score = required.length ? 60 * reqShare * (0.8 + 0.2 * proofShare) + (nice.length ? 10 * (niceHit.length / nice.length) : 5) : 50;
  if (jobLevel && profile.seniority) score += Math.abs(LEVEL[jobLevel] - LEVEL[profile.seniority]) < 1 ? 15 : 7;
  else score += 10;
  score -= enPenalty;
  // A city and not a word about working from home: most likely an office. Not sure enough to rule it out, enough to put it lower.
  if (job.workplace === "unknown" && at.countries.length && profile.workplaces.length === 1 && profile.workplaces[0] === "remote") score -= 15;
  const asked = job.signals?.monthsExperience ? Math.round(job.signals.monthsExperience / 12) : yearsAsked(job.description);
  if (asked === undefined || profile.yearsExperience === undefined) score += 6;
  else if (profile.yearsExperience >= asked) score += 10;
  else if (profile.yearsExperience >= asked - 1) score += 5;
  if (job.salary) score += 5;

  return {
    jobId: job.id,
    score: Math.round(Math.max(0, Math.min(100, score))),
    eligible: blockers.length === 0,
    blockers,
    matched,
    missing,
    unproven,
    read: required.length > 0,
  };
}
