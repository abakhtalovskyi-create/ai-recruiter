import { extractSkills } from "./skills.js";
import type { Fact, ProofProfile } from "../types.js";

/**
 * Fact ledger guard. Every line the AI writes into a tailored CV or cover letter
 * cites the facts it rests on. This deterministic check runs before the LLM
 * entailment check and blocks the cheap, common failures:
 *  - a line that cites nothing, or cites an unconfirmed / unknown fact;
 *  - a number (%, $, years, team size) that is in none of the cited facts;
 *  - a skill named in the line that neither the profile nor the cited facts have.
 */
export interface DraftLine {
  text: string;
  factIds: string[];
}

export interface LedgerIssue {
  line: number;
  code: "no_citation" | "unknown_fact" | "unconfirmed_fact" | "number_not_in_facts" | "skill_not_in_profile";
  detail: string;
}

const NUM = /(?:[$€£]\s?)?\d+(?:[.,]\d+)?\s?(?:%|k\b|m\b|x\b|\+)?/gi;

function numbers(s: string): string[] {
  return (s.match(NUM) ?? []).map((n) => n.toLowerCase().replace(/[\s,$€£+]/g, "")).filter((n) => n.length > 0);
}

export function checkLines(profile: ProofProfile, lines: DraftLine[]): LedgerIssue[] {
  const facts = new Map<string, Fact>(profile.facts.map((f) => [f.id, f]));
  const owned = new Set(profile.skills.map((s) => s.key));
  const issues: LedgerIssue[] = [];

  lines.forEach((l, i) => {
    if (!l.factIds.length) {
      issues.push({ line: i, code: "no_citation", detail: l.text });
      return;
    }
    const cited: Fact[] = [];
    for (const id of l.factIds) {
      const f = facts.get(id);
      if (!f) issues.push({ line: i, code: "unknown_fact", detail: id });
      else if (!f.confirmed) issues.push({ line: i, code: "unconfirmed_fact", detail: id });
      else cited.push(f);
    }
    const allowed = new Set(cited.flatMap((f) => numbers(f.text)));
    for (const n of numbers(l.text)) if (!allowed.has(n)) issues.push({ line: i, code: "number_not_in_facts", detail: n });
    const named = new Set(cited.flatMap((f) => extractSkills(f.text)));
    for (const k of extractSkills(l.text)) if (!owned.has(k) && !named.has(k)) issues.push({ line: i, code: "skill_not_in_profile", detail: k });
  });
  return issues;
}

/** Only confirmed facts count as proof, everywhere we write for the user. */
export function confirmedOnly(p: ProofProfile): ProofProfile {
  const ok = new Set(p.facts.filter((f) => f.confirmed).map((f) => f.id));
  return { ...p, facts: p.facts.filter((f) => f.confirmed), skills: p.skills.map((s) => ({ ...s, proof: s.proof.filter((id) => ok.has(id)) })) };
}
