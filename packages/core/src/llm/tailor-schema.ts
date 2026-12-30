import { z } from "zod/v4";
import { type DraftLine, type LedgerIssue, checkLines } from "../profile/ledger.js";
import { requiredAndNice } from "../profile/skills.js";
import { plural } from "../text.js";
import type { Fact, Job, ProofProfile } from "../types.js";

/** A tailored application: CV highlights and a short message, every line citing facts. */
export const TailorOutput = z.object({
  language: z.enum(["uk", "en"]).describe("Language of the job posting; write everything in it"),
  headline: z.string().describe("One-line CV headline for this job, using only facts"),
  cv_lines: z.array(z.object({ text: z.string(), fact_ids: z.array(z.string()) })).describe("4-6 CV bullets, most relevant to this job first"),
  message: z.array(z.object({ text: z.string(), fact_ids: z.array(z.string()) }))
    .describe("Djinni/email message to the recruiter, 3-5 sentences; greeting and closing sentences may cite []"),
});
export type TailorOutput = z.infer<typeof TailorOutput>;

export const TAILOR_SYSTEM = `You write job applications for a candidate, working for the candidate.
Rules, all strict:
- Use only the confirmed facts given. Never add employers, numbers, dates, skills or results that are not in a cited fact.
- Every CV line cites the ids of the facts it rests on. A message sentence that states anything about the candidate cites facts too; only the greeting and the closing may cite none.
- You may rephrase and translate a fact, but keep every number exactly as written in the fact.
- Pick the facts that matter most for this job's requirements. Fewer, stronger lines beat many.
- Write in the job's language (Ukrainian or English). Plain, confident, no clichés, no exclamation marks.
- If a required skill is missing from the facts, do not claim it. You may say the candidate is ready to learn it only if asked by the job and only once.`;

export interface Draft {
  language: "uk" | "en";
  headline: string;
  cvLines: DraftLine[];
  message: DraftLine[];
  /** Lines the ledger guard removed, with why. Shown to us, never sent. */
  dropped: { where: "cv" | "message"; text: string; issues: LedgerIssue["code"][] }[];
  source: "claude" | "template";
  /** The person's own version of the message; when present, this is what gets sent. */
  edited?: string;
}

export const draftText = (d: Pick<Draft, "message" | "edited">): string => d.edited ?? d.message.map((l) => l.text).join(" ");

export function tailorPrompt(p: ProofProfile, job: Job): string {
  const facts = p.facts.filter((f) => f.confirmed).map((f) => `<fact id="${f.id}" kind="${f.kind}">${f.text}</fact>`).join("\n");
  return `<job title="${job.title}" company="${job.company}">\n${job.description.slice(0, 12000)}\n</job>\n<candidate headline="${p.headline ?? ""}" years="${p.yearsExperience ?? ""}" level="${p.seniority ?? ""}">\n${facts}\n</candidate>`;
}

/**
 * Runs the ledger guard on a model draft: lines with an unknown/unconfirmed fact, a
 * number not in their facts or a skill the person lacks are dropped. Greeting and
 * closing (first and last message sentence) may cite nothing.
 */
export function guardDraft(p: ProofProfile, out: TailorOutput, source: Draft["source"] = "claude"): Draft {
  const dropped: Draft["dropped"] = [];
  const keep = (where: "cv" | "message", lines: { text: string; fact_ids: string[] }[]) =>
    lines.filter((l, i) => {
      const free = where === "message" && (i === 0 || i === lines.length - 1) && !l.fact_ids.length;
      const issues = checkLines(p, [{ text: l.text, factIds: l.fact_ids }]).filter((x) => !(free && x.code === "no_citation"));
      if (issues.length) dropped.push({ where, text: l.text, issues: issues.map((x) => x.code) });
      return !issues.length;
    }).map((l) => ({ text: l.text, factIds: l.fact_ids }));
  return { language: out.language, headline: out.headline, cvLines: keep("cv", out.cv_lines), message: keep("message", out.message), dropped, source };
}

const isEnglish = (s: string) => (s.match(/[a-z]/gi)?.length ?? 0) > 2 * (s.match(/[а-яіїєґ]/gi)?.length ?? 0);

/**
 * No-model fallback: the confirmed facts most relevant to the job, verbatim, and a
 * short message around them. Always passes the ledger because it only quotes facts.
 */
export function templateDraft(p: ProofProfile, job: Job): Draft {
  const { required, nice } = requiredAndNice(job.description);
  const want = new Set([...required, ...nice]);
  const score = (f: Fact) => {
    const t = f.text.toLowerCase();
    const skills = p.skills.filter((s) => s.proof.includes(f.id) && want.has(s.key)).length;
    return skills * 3 + (/\d/.test(t) ? 2 : 0) + (f.kind === "achievement" ? 2 : f.kind === "role" ? 1 : 0);
  };
  const facts = p.facts.filter((f) => f.confirmed && f.kind !== "education").sort((a, b) => score(b) - score(a));
  const top = facts.slice(0, 5);
  // Facts are quoted verbatim, so the message must be in their language; Claude translates when available.
  const en = isEnglish(job.description) && isEnglish(facts.map((f) => f.text).join(" ") || "x");
  const role = p.targetRoles[0] ?? p.headline ?? "";
  const years = p.yearsExperience != null ? Math.floor(p.yearsExperience) : undefined;
  const greet = en ? `Hello! I'd like to apply for the ${job.title} role at ${job.company}.` : `Добрий день! Хочу податися на вакансію ${job.title} у ${job.company}.`;
  const intro = role
    ? en ? `I'm a ${role}${years ? ` with ${years}+ years of experience` : ""}.` : `Я ${role}${years ? `, ${years}+ ${plural(years, "рік", "роки", "років")} досвіду` : ""}.`
    : undefined;
  const introFact = p.facts.find((f) => f.confirmed && f.kind === "role");
  const msg: DraftLine[] = [{ text: greet, factIds: [] }];
  // The intro states years: only keep it if a role fact carries the number.
  if (intro && introFact && (!years || introFact.text.includes(String(years)))) msg.push({ text: intro, factIds: [introFact.id] });
  for (const f of top.slice(0, 2)) msg.push({ text: f.text.replace(/\.?$/, "."), factIds: [f.id] });
  msg.push({ text: en ? "Happy to talk whenever suits you." : "Із задоволенням поговорю у зручний для вас час.", factIds: [] });
  return {
    language: en ? "en" : "uk",
    headline: p.headline ?? role,
    cvLines: top.map((f) => ({ text: f.text, factIds: [f.id] })),
    message: msg,
    dropped: [],
    source: "template",
  };
}
