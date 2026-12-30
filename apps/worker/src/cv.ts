import { type CvExtraction } from "@air/core";
import { extractCvCli, llmMode } from "@air/core/src/llm/claude-cli.js";
import { type Sql, applyExtraction, claimCv, cvFailed } from "@air/db";

export type Extract = (text: string) => Promise<CvExtraction>;

/** The configured way to read CVs, or undefined when there is no model access (then an admin does it by hand). */
export async function extractor(): Promise<{ mode: "api" | "cli"; run: Extract } | undefined> {
  const mode = llmMode();
  if (mode === "none") return undefined;
  if (mode === "cli") return { mode, run: (t) => extractCvCli(t) };
  const { extractCv } = await import("@air/core/src/llm/cv-extract.js");
  return { mode, run: (t) => extractCv(t) };
}

/** Parses every CV in the queue, one at a time. One bad CV never stops the rest. */
export async function parseWaitingCvs(sql: Sql, extract: Extract, o: { log?: (...a: unknown[]) => void; alive?: () => boolean } = {}): Promise<{ done: number; failed: number }> {
  const out = { done: 0, failed: 0 };
  while (o.alive?.() ?? true) {
    const cv = await claimCv(sql);
    if (!cv) break;
    try {
      const r = await applyExtraction(sql, cv.id, await extract(cv.text));
      out.done++;
      o.log?.("cv parsed", cv.id, r);
    } catch (e) {
      out.failed++;
      // The reason only: model errors can quote the CV, and logs are not the place for it.
      const reason = e instanceof Error ? `${e.name}: ${e.message.split("\n")[0]!.slice(0, 200)}` : "unknown error";
      await cvFailed(sql, cv.id, cv.attempts, reason);
      o.log?.("cv failed", cv.id, `attempt ${cv.attempts}`, e instanceof Error ? e.name : "");
      break; // try again on the next round, not in a tight loop
    }
  }
  return out;
}
