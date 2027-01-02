import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ANALYSIS_SYSTEM, type AnalysisInput, AnalysisOutput, analysisPrompt } from "../path/analysis.js";

/** The deep read through the API. The caller runs guardAnalysis on what comes back. */
export async function analyse(x: AnalysisInput, client = new Anthropic()): Promise<AnalysisOutput> {
  const res = await client.beta.messages.parse({
    model: "claude-opus-5-6",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "high", format: betaZodOutputFormat(AnalysisOutput) },
    system: ANALYSIS_SYSTEM,
    messages: [{ role: "user", content: analysisPrompt(x) }],
  });
  if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new Error(`Analysis failed: ${res.stop_reason}`);
  return res.parsed_output;
}
