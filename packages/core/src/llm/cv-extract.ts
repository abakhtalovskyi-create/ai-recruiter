import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { CV_SYSTEM, CvExtraction } from "./cv-schema.js";

/**
 * CV text -> structured extraction with Claude structured outputs.
 * Credentials: `ant auth login` or ANTHROPIC_API_KEY. Note: Claude Opus 5.6 needs
 * 30-day data retention; CVs are personal data, so the privacy notice must say so.
 */
export async function extractCv(cvText: string, client = new Anthropic()): Promise<CvExtraction> {
  const res = await client.beta.messages.parse({
    model: "claude-opus-5-6",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(CvExtraction) },
    system: CV_SYSTEM,
    messages: [{ role: "user", content: `<cv>\n${cvText}\n</cv>` }],
  });
  if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new Error(`CV extraction failed: ${res.stop_reason}`);
  return res.parsed_output;
}
