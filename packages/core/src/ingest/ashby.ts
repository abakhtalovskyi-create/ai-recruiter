import { z } from "zod";
import { htmlToText } from "../text.js";
import { type Adapter, SourceError, firstKnown, guessWorkplace, jobId, salaryFromText, workplaceFromText } from "./common.js";

const AshbyJob = z.object({
  id: z.string(),
  title: z.string(),
  location: z.string().optional(),
  secondaryLocations: z.array(z.object({ location: z.string() }).partial()).optional(),
  department: z.string().optional(),
  team: z.string().optional(),
  isRemote: z.boolean().nullish(),
  workplaceType: z.string().nullish(),
  employmentType: z.string().optional(),
  publishedAt: z.string().optional(),
  isListed: z.boolean().optional(),
  jobUrl: z.string(),
  applyUrl: z.string().optional(),
  descriptionPlain: z.string().optional(),
  descriptionHtml: z.string().optional(),
  compensation: z.object({ compensationTierSummary: z.string().nullish(), scrapeableCompensationSalarySummary: z.string().nullish() }).partial().nullish(),
});
const AshbyBoard = z.object({ jobs: z.array(AshbyJob) });

/** Public Job Postings API: https://developers.ashbyhq.com/docs/public-job-posting-api (no key). */
export const ashby: Adapter = async ({ board, company }, fetch) => {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`;
  const res = await fetch(url);
  if (!res.ok) throw new SourceError("ashby", board, res.status, "job board fetch failed");
  const data = AshbyBoard.parse(await res.json());
  return data.jobs
    .filter((j) => j.isListed !== false)
    .map((j) => {
      const description = j.descriptionPlain ?? htmlToText(j.descriptionHtml ?? "");
      const comp = j.compensation?.scrapeableCompensationSalarySummary ?? j.compensation?.compensationTierSummary ?? "";
      const locations = [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter((l): l is string => !!l);
      return {
        id: jobId("ashby", board, j.id),
        source: "ashby" as const,
        board,
        externalId: j.id,
        company: company ?? board,
        title: j.title.trim(),
        url: j.jobUrl,
        applyUrl: j.applyUrl,
        locations,
        // isRemote is also true for hybrid jobs, so it speaks last.
        workplace: firstKnown(guessWorkplace(j.workplaceType), guessWorkplace(j.location), j.isRemote ? "remote" : "unknown", workplaceFromText(description)),
        department: j.department ?? j.team,
        employmentType: j.employmentType,
        salary: salaryFromText(comp) ?? salaryFromText(description),
        description,
        publishedAt: j.publishedAt,
      };
    });
};
