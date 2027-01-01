import { z } from "zod/v4";
import { SKILLS } from "../profile/skills.js";
import { SPEECHES } from "../profile/speech.js";
import type { Fact, ProofProfile, Seniority, Skill, Workplace } from "../types.js";

/**
 * What the model must return for one CV. Every item quotes the CV line it came
 * from (`source_quote`), so a person can check it and the fact ledger can cite it.
 * Nothing here may be inferred beyond what the text says.
 */
export const CvExtraction = z.object({
  headline: z.string().describe("Current or last role and seniority as the CV states it, e.g. 'Middle Python developer'"),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "staff", "manager", "principal", "director", "unknown"]),
  years_experience: z.number().nullable().describe("Total years of professional experience in this field, computed from dates in the CV; null if dates are missing"),
  target_roles: z.array(z.string()).describe("Job titles this person would search for, from their CV's stated objective or recent roles"),
  english_level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2", "unknown"]),
  languages: z.array(z.string()).optional().describe("ISO 639-1 codes of the languages other than English that the CV says the person speaks at a working level, e.g. ['uk', 'de']; the language the CV is written in counts"),
  locations: z.array(z.string()).describe("City/country the CV says they live in or are willing to work in"),
  skills: z.array(
    z.object({
      name: z.string(),
      key: z.string().describe("Canonical key from the provided list when one matches, else a lowercase slug"),
      years: z.number().nullable(),
      evidence_fact_ids: z.array(z.string()).describe("ids of facts below where this skill was actually used"),
    }),
  ),
  facts: z.array(
    z.object({
      id: z.string().describe("f1, f2, ..."),
      kind: z.enum(["role", "achievement", "education", "certification", "project"]),
      text: z.string().describe("The fact in one sentence, keeping every number exactly as in the CV"),
      source_quote: z.string().describe("The exact CV text it comes from"),
    }),
  ),
  gaps_to_ask: z.array(z.string()).describe("Questions to ask the person where the CV is vague: missing dates, results without numbers, unclear stack"),
});
export type CvExtraction = z.infer<typeof CvExtraction>;

export const CV_SYSTEM = `You turn a CV into a structured, evidence-backed profile for a job-search assistant that works for the candidate.
Rules:
- Extract only what the CV states. Never invent employers, dates, numbers, skills or levels. If unsure, leave it out and add a question to gaps_to_ask.
- Every fact keeps its numbers exactly as written and quotes its source line verbatim.
- A skill gets evidence_fact_ids only when a fact shows it in use; a bare "Skills:" list gives a skill with no evidence.
- Use these canonical skill keys where they fit: ${Object.keys(SKILLS).join(", ")}.
- The CV may be in any language; write extracted text and the questions in the CV's language.`;

const WORKPLACES: Workplace[] = ["remote", "hybrid", "onsite"];

/** Only the ones we can use; nothing named means we do not know. */
const readLanguages = (l?: string[]): string[] | undefined => { const on = SPEECHES.filter((s) => l?.some((x) => x.toLowerCase().slice(0, 2) === s)); return on.length ? on : undefined; };

/** Maps the model's extraction to our profile. Facts start unconfirmed: the person confirms them. */
export function toProfile(userId: string, x: CvExtraction, prefs: { workplaces?: Workplace[]; workAuthorization: string[]; salaryFloor?: ProofProfile["salaryFloor"] }): ProofProfile {
  const facts: Fact[] = x.facts.map((f) => ({ id: f.id, kind: f.kind, text: f.text, evidence: [{ type: "cv", ref: f.source_quote }], confirmed: false }));
  const ids = new Set(facts.map((f) => f.id));
  const skills: Skill[] = x.skills.map((s) => ({ name: s.name, key: s.key, years: s.years ?? undefined, proof: s.evidence_fact_ids.filter((id) => ids.has(id)) }));
  return {
    userId,
    headline: x.headline,
    targetRoles: x.target_roles,
    seniority: x.seniority === "unknown" ? undefined : (x.seniority as Seniority),
    yearsExperience: x.years_experience ?? undefined,
    englishLevel: x.english_level === "unknown" ? undefined : x.english_level,
    languages: readLanguages(x.languages),
    skills,
    facts,
    locations: x.locations,
    workplaces: prefs.workplaces ?? WORKPLACES,
    workAuthorization: prefs.workAuthorization,
    salaryFloor: prefs.salaryFloor,
  };
}
