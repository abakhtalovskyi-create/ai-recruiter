import { z } from "zod";
import { htmlToText } from "../text.js";
import { type Adapter, SourceError, firstKnown, guessWorkplace, isPool, jobId, salaryFromText, workplaceFromText, yearly } from "./common.js";

const str = z.string().nullish();
const num = z.union([z.number(), z.string()]).nullish().transform((v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v)));
const Offer = z.object({
  id: z.number(),
  title: z.string(),
  careers_url: z.string(),
  careers_apply_url: str,
  company_name: str,
  department: str,
  employment_type_code: str,
  status: str,
  published_at: str,
  location: str,
  locations: z.array(z.object({ city: str, country: str })).nullish(),
  remote: z.boolean().nullish(),
  hybrid: z.boolean().nullish(),
  on_site: z.boolean().nullish(),
  description: str,
  requirements: str,
  salary: z.object({ min: num, max: num, period: str, currency: str }).nullish(),
});

/** Careers Site API: https://docs.recruitee.com/reference/offers (published jobs, no key). */
export const recruitee: Adapter = async ({ board, company }, fetch) => {
  const res = await fetch(`https://${encodeURIComponent(board)}.recruitee.com/api/offers/`);
  if (!res.ok) throw new SourceError("recruitee", board, res.status, "offers fetch failed");
  const { offers } = z.object({ offers: z.array(Offer) }).parse(await res.json());
  return offers.filter((o) => (o.status ?? "published") === "published" && !isPool(o.title)).map((o) => {
    const description = [o.description, o.requirements].map((x) => htmlToText(x ?? "")).filter(Boolean).join("\n\n");
    const places = (o.locations ?? []).map((l) => [/remote/i.test(l.city ?? "") ? "" : l.city, l.country].filter(Boolean).join(", ")).filter(Boolean);
    const at = o.published_at ? Date.parse(o.published_at.replace(" UTC", "Z").replace(" ", "T")) : NaN;
    const s = o.salary;
    return {
      id: jobId("recruitee", board, String(o.id)),
      source: "recruitee" as const,
      board,
      externalId: String(o.id),
      company: company ?? o.company_name ?? board,
      title: o.title.trim(),
      url: o.careers_url,
      applyUrl: o.careers_apply_url ?? undefined,
      // "Remote job" in `location` is not a place: where the person may live is in `locations`.
      locations: places.length ? [...new Set(places)] : o.location && !/^remote/i.test(o.location) ? [o.location] : [],
      // A company may allow several ways at once; the freest one is what the person can choose.
      workplace: firstKnown(o.remote ? "remote" : o.hybrid ? "hybrid" : o.on_site ? "onsite" : "unknown", guessWorkplace(o.title), workplaceFromText(description)),
      department: o.department ?? undefined,
      employmentType: o.employment_type_code ?? undefined,
      salary: s?.currency && (s.min || s.max)
        ? { min: yearly(s.min, s.period ?? undefined), max: yearly(s.max, s.period ?? undefined), currency: s.currency, period: "year" as const }
        : salaryFromText(description),
      description,
      publishedAt: Number.isNaN(at) ? undefined : new Date(at).toISOString(),
    };
  });
};
