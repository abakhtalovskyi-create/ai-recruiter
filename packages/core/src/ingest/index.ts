import { ashby } from "./ashby.js";
import type { Adapter, BoardRef, Fetch } from "./common.js";
import { greenhouse } from "./greenhouse.js";
import { lever } from "./lever.js";
export * from "./djinni.js";
export * from "./dou.js";
export * from "./jooble.js";
export * from "./feeds.js";
import type { Job, Source } from "../types.js";

export const adapters: Record<"greenhouse" | "lever" | "ashby", Adapter> = { greenhouse, lever, ashby };
export * from "./common.js";
export * from "./boards.js";
export { greenhouse, lever, ashby };

export interface CrawlResult {
  jobs: Job[];
  errors: { source: Source; board: string; message: string }[];
}

/** Crawls many boards with bounded concurrency; one failing board never stops the rest. */
export async function crawl(
  boards: (BoardRef & { source: "greenhouse" | "lever" | "ashby" })[],
  fetch: Fetch,
  concurrency = 8,
): Promise<CrawlResult> {
  const out: CrawlResult = { jobs: [], errors: [] };
  let next = 0;
  const worker = async () => {
    while (next < boards.length) {
      const b = boards[next++]!;
      try {
        out.jobs.push(...(await adapters[b.source](b, fetch)));
      } catch (e) {
        out.errors.push({ source: b.source, board: b.board, message: e instanceof Error ? e.message : String(e) });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, boards.length) }, worker));
  return out;
}
