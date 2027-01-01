import { z } from "zod";
import { htmlToText } from "../text.js";
import { type Adapter, SourceError, firstKnown, guessWorkplace, jobId, salaryFromText, workplaceFromText, yearly } from "./common.js";

const LeverPosting = z.object({
  id: z.string(),
  text: z.string(),
  hostedUrl: z.string(),
  applyUrl: z.string().optional(),
  createdAt: z.number().optional(),
  workplaceType: z.string().optional(),
  descriptionPlain: z.string().optional(),
  description: z.string().optional(),
  additionalPlain: z.string().optional(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).optional(),
  categories: z
    .object({
      location: z.string().optional(),
      allLocations: z.array(z.string()).optional(),
      team: z.string().optional(),
      department: z.string().optional(),
      commitment: z.string().optional(),
    })
    .partial()
    .optional(),
  salaryRange: z
    .object({ min: z.number().optional(), max: z.number().optional(), currency: z.string().optional(), interval: z.string().optional() })
    .optional(),
});

/** Public Postings API: https://github.com/lever/postings-api (read only, no key). */
export const lever: Adapter = async ({ board, company }, fetch) => {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(board)}?mode=json`;
  const res = await fetch(url);
  if (!res.ok) throw new SourceError("lever", board, res.status, "postings fetch failed");
  const postings = z.array(LeverPosting).parse(await res.json());
  return postings.map((p) => {
    const lists = (p.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`).join("\n\n");
    const description = [p.descriptionPlain ?? htmlToText(p.description ?? ""), lists, p.additionalPlain ?? ""]
      .filter(Boolean)
      .join("\n\n")
      .trim();
    const c = p.categories ?? {};
    const sr = p.salaryRange;
    const salary = sr && (sr.min || sr.max)
      ? { min: yearly(sr.min, sr.interval), max: yearly(sr.max, sr.interval), currency: sr.currency, period: "year" as const }
      : salaryFromText(description);
    return {
      id: jobId("lever", board, p.id),
      source: "lever" as const,
      board,
      externalId: p.id,
      company: company ?? board,
      title: p.text.trim(),
      url: p.hostedUrl,
      applyUrl: p.applyUrl,
      locations: c.allLocations?.length ? c.allLocations : c.location ? [c.location] : [],
      workplace: firstKnown(guessWorkplace(p.workplaceType), guessWorkplace(c.location, p.text), workplaceFromText(description)),
      department: c.department ?? c.team,
      employmentType: c.commitment,
      salary,
      description,
      publishedAt: p.createdAt ? new Date(p.createdAt).toISOString() : undefined,
    };
  });
};
