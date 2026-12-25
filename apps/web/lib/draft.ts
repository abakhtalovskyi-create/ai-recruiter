import "server-only";
import { type Draft, type Job, type ProofProfile, templateDraft } from "@air/core";

/** Claude draft when a key is configured, the fact-only template otherwise. */
export async function makeDraft(p: ProofProfile, job: Job): Promise<Draft> {
  if (!process.env.ANTHROPIC_API_KEY) return templateDraft(p, job);
  const { tailor } = await import("@air/core/src/llm/tailor");
  return tailor(p, job);
}

/** Only confirmed facts count as proof, everywhere we write for the user. */
export function confirmedOnly(p: ProofProfile): ProofProfile {
  const ok = new Set(p.facts.filter((f) => f.confirmed).map((f) => f.id));
  return { ...p, facts: p.facts.filter((f) => f.confirmed), skills: p.skills.map((s) => ({ ...s, proof: s.proof.filter((id) => ok.has(id)) })) };
}
