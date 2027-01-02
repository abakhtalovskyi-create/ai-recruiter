import "server-only";
import { type Draft, type Job, type ProofProfile, templateDraft } from "@air/core";

/** Claude draft (API key, or the subscription CLI while testing); the fact-only template otherwise. */
export async function makeDraft(p: ProofProfile, job: Job): Promise<Draft> {
  const { llmMode, tailorCli } = await import("@air/core/src/llm/claude-cli");
  const mode = llmMode();
  if (mode === "none") return templateDraft(p, job);
  if (mode === "cli") return tailorCli(p, job);
  const { tailor } = await import("@air/core/src/llm/tailor");
  return tailor(p, job);
}

export { confirmedOnly } from "@air/core";
