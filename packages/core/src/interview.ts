import { jobAsks } from "./profile/asks.js";
import { skillName } from "./report/person.js";
import type { T } from "./i18n/t.js";
import type { Job, ProofProfile } from "./types.js";

export interface InterviewPrep {
  /** Required skills the person can back up, each with the facts to tell about. */
  strong: { skill: string; facts: string[] }[];
  /** Required skills they list without an example: prepare one. */
  prepare: string[];
  /** Required skills they lack: decide what to say honestly. */
  gaps: string[];
  /** Achievements with numbers, for "tell me about yourself". */
  stories: string[];
  /** What to ask the employer, from what the posting leaves unsaid. */
  ask: string[];
}

/** Interview notes built only from the posting and confirmed facts. No model, nothing invented. */
export function interviewPrep(t: T, p: ProofProfile, job: Job): InterviewPrep {
  const { required } = jobAsks(job);
  const facts = new Map(p.facts.filter((f) => f.confirmed).map((f) => [f.id, f.text]));
  const have = new Map(p.skills.map((s) => [s.key, s]));
  const strong: InterviewPrep["strong"] = [], prepare: string[] = [], gaps: string[] = [];
  for (const k of required) {
    const s = have.get(k);
    if (!s) { gaps.push(skillName(t, k)); continue; }
    const proof = s.proof.map((id) => facts.get(id)).filter((t): t is string => !!t);
    if (proof.length) strong.push({ skill: skillName(t, k), facts: proof.slice(0, 2) }); else prepare.push(skillName(t, k));
  }
  const stories = p.facts.filter((f) => f.confirmed && f.kind === "achievement" && /\d/.test(f.text)).slice(0, 3).map((f) => f.text);
  const d = job.description.toLowerCase();
  const ask = [t("What will my first three months look like?"), t("How will you know the person is doing well?")];
  if (!job.salary) ask.push(t("What is the salary range for this position?"));
  if (!/команд|team/.test(d)) ask.push(t("Who is on the team, and who will I work with every day?"));
  if (!/етап|interview process|hiring process|співбесід/.test(d)) ask.push(t("What are the next steps, and when should I expect an answer?"));
  if (job.workplace === "unknown") ask.push(t("Is remote work possible?"));
  return { strong, prepare, gaps, stories, ask };
}
