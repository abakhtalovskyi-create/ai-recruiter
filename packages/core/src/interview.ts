import { requiredAndNice } from "./profile/skills.js";
import { skillName } from "./report/person.js";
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
export function interviewPrep(p: ProofProfile, job: Job): InterviewPrep {
  const { required } = requiredAndNice(job.description);
  const facts = new Map(p.facts.filter((f) => f.confirmed).map((f) => [f.id, f.text]));
  const have = new Map(p.skills.map((s) => [s.key, s]));
  const strong: InterviewPrep["strong"] = [], prepare: string[] = [], gaps: string[] = [];
  for (const k of required) {
    const s = have.get(k);
    if (!s) { gaps.push(skillName(k)); continue; }
    const proof = s.proof.map((id) => facts.get(id)).filter((t): t is string => !!t);
    if (proof.length) strong.push({ skill: skillName(k), facts: proof.slice(0, 2) }); else prepare.push(skillName(k));
  }
  const stories = p.facts.filter((f) => f.confirmed && f.kind === "achievement" && /\d/.test(f.text)).slice(0, 3).map((f) => f.text);
  const d = job.description.toLowerCase();
  const ask = ["Які задачі чекають на мене в перші три місяці?", "За чим ви зрозумієте, що людина справляється?"];
  if (!job.salary) ask.push("Яка вилка зарплати на цю позицію?");
  if (!/команд|team/.test(d)) ask.push("Хто в команді і з ким я працюватиму щодня?");
  if (!/етап|interview process|hiring process|співбесід/.test(d)) ask.push("Які наступні етапи і коли чекати відповіді?");
  if (job.workplace === "unknown") ask.push("Чи можна працювати віддалено?");
  return { strong, prepare, gaps, stories, ask };
}
