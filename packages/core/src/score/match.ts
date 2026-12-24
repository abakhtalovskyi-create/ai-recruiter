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
  PL: /\b(poland|warsaw|krakow|wroclaw)\b/i,
  UA: /\b(ukraine|kyiv|lviv)\b/i,
  EU: /\b(europe|emea|eu\b)\b/i,
};
const EU = new Set(["DE", "PL", "FR", "ES", "NL", "IT", "PT", "CZ", "RO", "SE", "IE", "AT", "BE", "LT", "LV", "EE"]);

function titleFits(profile: ProofProfile, job: Job): boolean {
  const t = normalise(job.title);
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

export function match(profile: ProofProfile, job: Job): MatchResult {
  const blockers: string[] = [];
  const reasons: string[] = [];

  if (!titleFits(profile, job)) blockers.push("Роль не з твого списку цілей");

  if (job.workplace !== "unknown" && profile.workplaces.length && !profile.workplaces.includes(job.workplace))
    blockers.push(`Формат роботи: ${job.workplace}`);

  const countries = restrictedTo(job);
  if (countries.length) {
    const auth = new Set(profile.workAuthorization);
    const ok = countries.some((c) => auth.has(c) || (c === "EU" && [...auth].some((a) => EU.has(a))));
    if (!ok) blockers.push(`Потрібне право на роботу: ${countries.join(", ")}`);
  }

  const jobLevel = seniorityFromTitle(job.title);
  if (jobLevel && profile.seniority) {
    const gap = LEVEL[jobLevel] - LEVEL[profile.seniority];
    if (gap >= 2 || gap <= -2) blockers.push(`Рівень ${jobLevel} далекий від твого (${profile.seniority})`);
  }

  if (profile.salaryFloor && job.salary?.max && job.salary.currency === profile.salaryFloor.currency && job.salary.max < profile.salaryFloor.amount)
    blockers.push(`Максимум ${job.salary.max} ${job.salary.currency} нижче твого мінімуму`);

  const { required, nice } = requiredAndNice(job.description);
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
  const asked = yearsAsked(job.description);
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
