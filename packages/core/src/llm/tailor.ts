import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Job, ProofProfile } from "../types.js";
import { type Draft, TAILOR_SYSTEM, TailorOutput, guardDraft, tailorPrompt, templateDraft } from "./tailor-schema.js";

/** Tailored CV lines + message with Claude, then the ledger guard. Falls back to the template on any failure. */
export async function tailor(p: ProofProfile, job: Job, client = new Anthropic()): Promise<Draft> {
  try {
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-6",
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(TailorOutput) },
      system: TAILOR_SYSTEM,
      messages: [{ role: "user", content: tailorPrompt(p, job) }],
    });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new Error(String(res.stop_reason));
    const d = guardDraft(p, res.parsed_output);
    // If the guard had to drop most of it, the template is the honest answer.
    return d.cvLines.length >= 2 ? d : templateDraft(p, job);
  } catch {
    return templateDraft(p, job);
  }
}
