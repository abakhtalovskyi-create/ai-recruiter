import { z } from "zod";
import { htmlToText } from "../text.js";
import { type Adapter, SourceError, guessWorkplace, jobId, salaryFromText } from "./common.js";

const GhJob = z.object({
  id: z.number(),
  title: z.string(),
  absolute_url: z.string(),
  updated_at: z.string().optional(),
  first_published: z.string().nullish(),
  location: z.object({ name: z.string() }).partial().nullish(),
  content: z.string().nullish(),
  departments: z.array(z.object({ name: z.string() })).optional(),
  offices: z.array(z.object({ name: z.string() })).optional(),
  company_name: z.string().optional(),
});
const GhBoard = z.object({ jobs: z.array(GhJob) });

/** Public Job Board API: https://developers.greenhouse.io/job-board.html (read only, no key). */
export const greenhouse: Adapter = async ({ board, company }, fetch) => {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`;
  const res = await fetch(url);
  if (!res.ok) throw new SourceError("greenhouse", board, res.status, "board fetch failed");
  const data = GhBoard.parse(await res.json());
  return data.jobs.map((j) => {
    const description = htmlToText(j.content ?? "");
    const loc = j.location?.name ?? "";
    return {
      id: jobId("greenhouse", board, String(j.id)),
      source: "greenhouse" as const,
      board,
      externalId: String(j.id),
      company: company ?? j.company_name ?? board,
      title: j.title.trim(),
      url: j.absolute_url,
      locations: loc ? loc.split(/\s*[;|]\s*/) : (j.offices ?? []).map((o) => o.name),
      workplace: guessWorkplace(loc, j.title),
      department: j.departments?.[0]?.name,
      salary: salaryFromText(description),
      description,
      publishedAt: j.first_published ?? undefined,
      updatedAt: j.updated_at,
    };
  });
};
