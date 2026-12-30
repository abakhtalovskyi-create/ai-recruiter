import { LEVEL, seniorityFromTitle, yearsAsked } from "../profile/seniority.js";
import { requiredAndNice } from "../profile/skills.js";
import { normalise } from "../text.js";
import type { Job, ProofProfile } from "../types.js";

export interface MatchResult {
  jobId: string;
  /** 0–100. Only meaningful when `eligible`. */
  score: number;
  eligible: boolean;
  /** Hard blockers: why we would not show this job at all. */
  blockers: string[];
  /** What the user has that the job asks for. */
  matched: string[];
  /** Required skills the profile lacks: the gap list for coaching. */
  missing: string[];
  /** Required skills the user claims but has no proof for yet. */
  unproven: string[];
  reasons: string[];
}

const COUNTRY_WORDS: Record<string, RegExp> = {
  US: /\b(united states|usa|u\.s\.|us\b|remote - us|us remote|americas|north america)\b/i,
  CA: /\b(canada)\b/i,
  GB: /\b(united kingdom|uk\b|london|england)\b/i,
  DE: /\b(germany|berlin|munich)\b/i,
  PL: /\b(poland|warsaw|krakow|wroclaw|gdansk)\b/i,
  UA: /(ukraine|україна|kyiv|kiev|lviv|kharkiv|dnipro|odesa|odessa|київ|львів|харків|дніпро|одеса|вінниця|запоріжжя|івано-франківськ|тернопіль|чернівці|ужгород|полтава|черкаси|житомир|рівне|луцьк|хмельницький|суми|чернігів|миколаїв|херсон|кропивницький)/i,
  EU: /\b(eu|european union)\b/i,
  // Geographic Europe as boards use it ("Remote - Europe", Djinni's region): Ukraine is in it.
  EUROPE: /\b(europe|emea)\b/i,
};
const EUROPE_EXTRA = new Set(["UA", "GB", "CH", "NO", "MD", "GE", "RS", "BA", "ME", "MK", "AL"]);
const EU = new Set(["DE", "PL", "FR", "ES", "NL", "IT", "PT", "CZ", "RO", "SE", "IE", "AT", "BE", "LT", "LV", "EE"]);

// Role families that share words with others ("Python AQA Engineer" is not a "Python Engineer" job).
const FAMILIES: [string, RegExp][] = [
  ["qa", /\b(qa|aqa|sdet|tester|testing|quality assurance)\b/],
  ["devops", /\b(devops|sre|site reliability|platform engineer)\b/],
  ["data", /\b(data scientist|data analyst|data engineer|ml engineer|machine learning)\b/],
  ["design", /\b(designer|ui\/ux|ux|ui)\b/],
  ["manager", /\b(manager|owner|head of|director|lead generation)\b/],
];
const families = (s: string) => new Set(FAMILIES.filter(([, re]) => re.test(s)).map(([f]) => f));

export function titleFits(profile: ProofProfile, job: Job): boolean {
  const t = normalise(job.title);
  const jobFam = families(t);
  const targetFam = new Set(profile.targetRoles.flatMap((r) => [...families(normalise(r))]));
  for (const f of jobFam) if (!targetFam.has(f)) return false;
  return profile.targetRoles.some((r) => {
    const words = normalise(r).split(/\s+/).filter((w) => w.length > 2 && !["senior", "junior", "lead"].includes(w));
    return words.length > 0 && words.every((w) => t.includes(w));
  });
}

/** Countries a location restricts to, or [] when it says nothing we recognise. */
function restrictedTo(job: Job): string[] {
  const where = job.locations.join(" | ");
  return Object.entries(COUNTRY_WORDS).filter(([, re]) => re.test(where)).map(([c]) => c);
}

// Reading requirements out of a description is the slow part, and it does not depend on the person.
const ASKS = new WeakMap<Job, ReturnType<typeof requiredAndNice>>();
export function jobAsks(job: Job): ReturnType<typeof requiredAndNice> {
  let a = ASKS.get(job);
  if (!a) ASKS.set(job, (a = requiredAndNice(job.description)));
  return a;
}

/** The kind of a hard blocker, for grouping and for naming the condition that failed. */
export type Blocker = "role" | "format" | "country" | "level" | "salary" | "english";
export function blockerKind(b: string): Blocker {
  return b.startsWith("Роль") ? "role" : b.startsWith("Формат") ? "format" : b.startsWith("Потрібне право") ? "country" : b.startsWith("Рівень") ? "level" : b.startsWith("Максимум") ? "salary" : "english";
}

export function match(profile: ProofProfile, job: Job): MatchResult {
  const blockers: string[] = [];
  const reasons: string[] = [];

  if (!titleFits(profile, job)) blockers.push("Роль не з твого списку цілей");

  if (job.workplace !== "unknown" && profile.workplaces.length && !profile.workplaces.includes(job.workplace))
    blockers.push(`Формат роботи: ${{ remote: "віддалено", hybrid: "гібрид", onsite: "офіс" }[job.workplace]}`);

  const countries = restrictedTo(job);
  if (countries.length) {
    const auth = new Set(profile.workAuthorization);
    const ok = countries.some((c) => auth.has(c) || (c === "EU" && [...auth].some((a) => EU.has(a))) || (c === "EUROPE" && [...auth].some((a) => EU.has(a) || EUROPE_EXTRA.has(a))));
    if (!ok) blockers.push(`Потрібне право на роботу: ${countries.join(", ")}`);
  }

  const jobLevel = seniorityFromTitle(job.title);
  if (jobLevel && profile.seniority) {
    const gap = LEVEL[jobLevel] - LEVEL[profile.seniority];
    if (gap >= 2 || gap <= -2) blockers.push(`Рівень: ${jobLevel} далекий від твого (${profile.seniority})`);
  }

  if (profile.salaryFloor && job.salary?.max && job.salary.currency === profile.salaryFloor.currency && job.salary.max < profile.salaryFloor.amount)
    blockers.push(`Максимум ${job.salary.max} ${job.salary.currency} нижче твого мінімуму`);

  const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const asksEn = CEFR.indexOf((job.signals?.englishLevel ?? "").slice(0, 2).toUpperCase());
  const hasEn = CEFR.indexOf((profile.englishLevel ?? "").slice(0, 2).toUpperCase());
  let enPenalty = 0;
  if (asksEn >= 0 && hasEn >= 0) {
    if (asksEn - hasEn >= 2) blockers.push(`Англійська: просять ${CEFR[asksEn]}, у тебе ${CEFR[hasEn]}`);
    else if (asksEn - hasEn === 1) { enPenalty = 8; reasons.push(`Англійська на рівень нижча за потрібну (${CEFR[asksEn]})`); }
  }

  const { required, nice } = jobAsks(job);
  const have = new Map(profile.skills.map((s) => [s.key, s]));
  const matched = required.filter((k) => have.has(k));
  const missing = required.filter((k) => !have.has(k));
  const unproven = matched.filter((k) => (have.get(k)?.proof.length ?? 0) === 0);
  const niceHit = nice.filter((k) => have.has(k));

  // Skills: 60 points, proof bonus inside it. Nice-to-haves: 10. Level: 15. Years: 10. Salary known: 5.
  const reqShare = required.length ? matched.length / required.length : 0.5;
  const proofShare = matched.length ? (matched.length - unproven.length) / matched.length : 0;
  let score = 60 * reqShare * (0.8 + 0.2 * proofShare);
  score += nice.length ? 10 * (niceHit.length / nice.length) : 5;
  if (jobLevel && profile.seniority) score += Math.abs(LEVEL[jobLevel] - LEVEL[profile.seniority]) < 1 ? 15 : 7;
  else score += 10;
  score -= enPenalty;
  const asked = job.signals?.monthsExperience ? Math.round(job.signals.monthsExperience / 12) : yearsAsked(job.description);
  if (asked === undefined || profile.yearsExperience === undefined) score += 6;
  else if (profile.yearsExperience >= asked) score += 10;
  else if (profile.yearsExperience >= asked - 1) score += 5;
  if (job.salary) score += 5;

  if (required.length) reasons.push(`Є ${matched.length} з ${required.length} потрібних навичок`);
  if (unproven.length) reasons.push(`Без доказів: ${unproven.join(", ")}`);
  if (asked !== undefined) reasons.push(`Просять від ${asked} років досвіду`);

  return {
    jobId: job.id,
    score: Math.round(Math.min(100, score)),
    eligible: blockers.length === 0,
    blockers,
    matched,
    missing,
    unproven,
    reasons,
  };
}
