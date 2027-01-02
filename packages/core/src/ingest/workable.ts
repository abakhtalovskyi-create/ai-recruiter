import { z } from "zod";
import { htmlToText } from "../text.js";
import type { Job } from "../types.js";
import { type Adapter, SourceError, firstKnown, guessWorkplace, isPool, jobId, salaryFromText, workplaceFromText } from "./common.js";

const str = z.string().nullish();
const WorkableJob = z.object({
  title: z.string(),
  shortcode: z.string(),
  url: z.string(),
  application_url: str,
  employment_type: str,
  telecommuting: z.boolean().nullish(),
  department: str,
  published_on: str,
  country: str,
  city: str,
  description: str,
});

/**
 * Published jobs of one company, no key:
 * https://help.workable.com/hc/en-us/articles/115012771647-Using-the-Workable-API-to-create-a-careers-page
 * It answers about ten requests a minute, so the crawler goes slowly here.
 */
export const workable: Adapter = async ({ board, company }, fetch) => {
  const res = await fetch(`https://www.workable.com/api/accounts/${encodeURIComponent(board)}?details=true`);
  if (!res.ok) throw new SourceError("workable", board, res.status, "jobs fetch failed");
  const data = z.object({ name: str, jobs: z.array(WorkableJob) }).parse(await res.json());
  const out = new Map<string, Job>();
  for (const j of data.jobs) {
    if (isPool(j.title)) continue;
    const place = [j.city, j.country].filter(Boolean).join(", ");
    // A job open in six cities comes as six rows with one code.
    const met = out.get(j.shortcode);
    if (met) { if (place && !met.locations.includes(place)) met.locations.push(place); continue; }
    const description = htmlToText(j.description ?? "");
    out.set(j.shortcode, {
      id: jobId("workable", board, j.shortcode),
      source: "workable",
      board,
      externalId: j.shortcode,
      company: company ?? data.name ?? board,
      title: j.title.trim(),
      url: j.url,
      applyUrl: j.application_url ?? undefined,
      locations: place ? [place] : [],
      workplace: firstKnown(j.telecommuting ? "remote" : "unknown", guessWorkplace(j.title), workplaceFromText(description)),
      department: j.department || undefined,
      employmentType: j.employment_type || undefined,
      salary: salaryFromText(description),
      description,
      publishedAt: j.published_on && !Number.isNaN(Date.parse(j.published_on)) ? new Date(j.published_on).toISOString() : undefined,
    });
  }
  return [...out.values()];
};
