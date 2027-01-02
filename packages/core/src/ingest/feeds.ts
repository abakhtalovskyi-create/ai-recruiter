import { z } from "zod";
import { isDigital } from "../profile/digital.js";
import { htmlToText } from "../text.js";
import type { Job, Salary } from "../types.js";
import { type Fetch, SourceError, firstKnown, guessWorkplace, jobId, salaryFromText, workplaceFromText, yearly } from "./common.js";

/**
 * Job sites that publish an open feed of everybody's jobs, one adapter per site. Terms read on 2027-01-02:
 *  - Himalayas, Remote OK and Jobicy let anyone show their jobs, also in a paid product, as long as the site is
 *    named, linked to, and the person applies through the site's own link. So `url` is always that link.
 *  - Remotive forbids showing its jobs to collect sign-ups, and Arbeitnow asks a fee for commercial use.
 *    Both stay off until they agree: FEEDS_AGREED=remotive,arbeitnow.
 * Jobs of these sites must not be passed on to other boards, so no JobPosting markup for them either.
 */
export const OPEN_FEEDS = ["himalayas", "remoteok", "jobicy"] as const;
export const ASK_FIRST_FEEDS = ["remotive", "arbeitnow"] as const;
export type FeedSource = (typeof OPEN_FEEDS)[number] | (typeof ASK_FIRST_FEEDS)[number];
export const FEEDS: readonly FeedSource[] = [...OPEN_FEEDS, ...ASK_FIRST_FEEDS];
export const FEED_HOME: Record<FeedSource, string> = {
  himalayas: "https://himalayas.app", remoteok: "https://remoteok.com", jobicy: "https://jobicy.com", remotive: "https://remotive.com", arbeitnow: "https://www.arbeitnow.com",
};
export const isFeed = (s: unknown): s is FeedSource => FEEDS.includes(s as FeedSource);
/** The feeds to read: the open ones, and those of the others whose owners have agreed. */
export const feedsOn = (agreed = ""): FeedSource[] => {
  const yes = agreed.split(",").map((x) => x.trim().toLowerCase());
  return [...OPEN_FEEDS, ...ASK_FIRST_FEEDS.filter((f) => yes.includes(f))];
};

type Raw = { id: string; company: string; title: string; url: string; locations: string[]; html: string; remote?: boolean; type?: string; department?: string; salary?: Salary; published?: string; expires?: string };
const iso = (v: string | number | null | undefined): string | undefined => {
  if (v == null || v === "") return undefined;
  // Some feeds count seconds, others write "2027-01-01 10:00:00" and mean UTC.
  const d = typeof v === "number" ? new Date(v * 1000) : new Date(/^\d{4}-\d\d-\d\d[ T][\d:.]+$/.test(v) ? `${v.replace(" ", "T")}Z` : v);
  return Number.isNaN(+d) ? undefined : d.toISOString();
};
const pay = (min: number | null | undefined, max: number | null | undefined, currency: string | null | undefined, period?: string | null): Salary | undefined => {
  if (!min && !max) return undefined;
  const k = /fortnight|bi-?week/i.test(period ?? "") ? 26 : 0, y = (n: number | null | undefined) => (n ? (k ? Math.round(n * k) : yearly(n, period ?? undefined)) : undefined);
  return { min: y(min), max: y(max), currency: /^[A-Z]{3}$/.test(currency ?? "") ? currency! : "USD", period: "year" };
};
const num = z.coerce.number().nullish().catch(null), str = z.string().nullish().catch(null), list = z.array(z.string()).nullish().catch(null);

function toJob(source: FeedSource, r: Raw): Job {
  const description = htmlToText(r.html), title = htmlToText(r.title);
  return {
    id: jobId(source, source, r.id), source, board: source, externalId: r.id, company: htmlToText(r.company) || "—", title, url: r.url,
    locations: r.locations.map((x) => x.trim()).filter(Boolean),
    workplace: r.remote ? "remote" : firstKnown(guessWorkplace(title, ...r.locations), workplaceFromText(description)),
    department: r.department, employmentType: r.type, salary: r.salary ?? salaryFromText(description), description, publishedAt: r.published,
    ...(r.expires && { signals: { expiresAt: r.expires } }),
  };
}
/** One malformed posting does not spoil the page; a link that leads elsewhere than the site itself is not taken. */
function readAll<S extends z.ZodType>(source: FeedSource, shape: S, rows: unknown[], f: (x: z.infer<S>) => Raw): Job[] {
  const home = new URL(FEED_HOME[source]).hostname.replace(/^www\./, "");
  // Arbeitnow sends Dutch jobs to arbeitnow.nl, British ones to arbeitnow.co.uk and so on.
  const own = (h: string) => h === home || h.endsWith(`.${home}`) || (source === "arbeitnow" && /^(?:www\.)?arbeitnow\.(?:[a-z]{2}|co\.uk)$/.test(h));
  return rows.flatMap((x) => {
    const p = shape.safeParse(x);
    if (!p.success) return [];
    const job = toJob(source, f(p.data)), at = URL.canParse(job.url) ? new URL(job.url) : null;
    return at?.protocol === "https:" && own(at.hostname) ? [job] : [];
  });
}
/** A feed that changed its shape must show up as an error, not as an empty day. */
const rowsOf = (source: FeedSource, body: unknown, key?: string): unknown[] => {
  const rows = key ? (body as Record<string, unknown> | null)?.[key] : body;
  if (!Array.isArray(rows)) throw new SourceError(source, source, 200, "unexpected answer");
  return rows;
};

const Himalayas = z.object({
  title: z.string(), companyName: z.string(), applicationLink: z.string(), guid: z.string(), description: str, employmentType: str,
  minSalary: num, maxSalary: num, currency: str, salaryPeriod: str, pubDate: num, expiryDate: num, categories: list,
  locationRestrictions: z.array(z.union([z.string(), z.object({ name: z.string() }).transform((x) => x.name)])).nullish(),
});
export const parseHimalayas = (body: unknown): Job[] => readAll("himalayas", Himalayas, rowsOf("himalayas", body, "jobs"), (j) => ({
  id: j.guid.replace(/^https?:\/\/[^/]+\//, ""), company: j.companyName, title: j.title, url: j.applicationLink, html: j.description ?? "", remote: true,
  locations: j.locationRestrictions?.length ? j.locationRestrictions : ["Worldwide"], type: j.employmentType ?? undefined, department: j.categories?.[0]?.replace(/-/g, " "),
  salary: pay(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod), published: iso(j.pubDate), expires: iso(j.expiryDate),
}));

/** Remote OK sends letters beyond ASCII encoded twice: "ŌURA" and "don’t" arrive as pairs and triples of Latin-1 signs. */
const twice = (s: string) => s.replace(/[\u00c2-\u00f4][\u0080-\u00bf]+/g, (x) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(x, (c) => c.charCodeAt(0))); } catch { return x; } });
const RemoteOk = z.object({
  id: z.coerce.string(), position: z.string(), company: z.string(), url: z.string(), location: str, description: str, date: str, salary_min: num, salary_max: num,
});
/** The first row is the legal notice, which has no position and so falls out. */
export const parseRemoteOk = (body: unknown): Job[] => readAll("remoteok", RemoteOk, rowsOf("remoteok", body), (j) => ({
  id: j.id, company: twice(j.company), title: twice(j.position), url: j.url, html: twice(j.description ?? ""), remote: true, locations: [twice(j.location || "Remote")],
  salary: pay(j.salary_min, j.salary_max, "USD"), published: iso(j.date),
}));

const Jobicy = z.object({
  id: z.coerce.string(), url: z.string(), jobTitle: z.string(), companyName: z.string(), jobGeo: z.union([z.string(), z.array(z.string())]).nullish(), jobType: z.union([z.string(), z.array(z.string())]).nullish(),
  jobDescription: str, jobExcerpt: str, pubDate: str, expiryDate: str, salaryMin: num, salaryMax: num, salaryCurrency: str, salaryPeriod: str,
});
export const parseJobicy = (body: unknown): Job[] => readAll("jobicy", Jobicy, rowsOf("jobicy", body, "jobs"), (j) => ({
  id: j.id, company: j.companyName, title: j.jobTitle, url: j.url, html: j.jobDescription || j.jobExcerpt || "", remote: true,
  locations: [j.jobGeo ?? "Remote"].flat().flatMap((x) => x.split(",")), type: [j.jobType ?? []].flat().join(", ") || undefined,
  salary: pay(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod), published: iso(j.pubDate), expires: iso(j.expiryDate),
}));

const Remotive = z.object({
  id: z.coerce.string(), url: z.string(), title: z.string(), company_name: z.string(), category: str, job_type: str, publication_date: str, candidate_required_location: str, salary: str, description: str,
});
export const parseRemotive = (body: unknown): Job[] => readAll("remotive", Remotive, rowsOf("remotive", body, "jobs"), (j) => ({
  id: j.id, company: j.company_name, title: j.title, url: j.url, html: j.description ?? "", remote: true, locations: (j.candidate_required_location || "Remote").split(","),
  department: j.category ?? undefined, type: j.job_type ?? undefined, salary: salaryFromText(j.salary ?? ""), published: iso(j.publication_date),
}));

const Arbeitnow = z.object({ slug: z.string(), company_name: z.string(), title: z.string(), description: str, remote: z.boolean().nullish(), url: z.string(), job_types: list, location: str, created_at: num });
export const parseArbeitnow = (body: unknown): Job[] => readAll("arbeitnow", Arbeitnow, rowsOf("arbeitnow", body, "data"), (j) => ({
  id: j.slug, company: j.company_name, title: j.title, url: j.url, html: j.description ?? "", remote: !!j.remote, locations: j.location ? [j.location] : [],
  type: j.job_types?.join(", ") || undefined, published: iso(j.created_at),
}));

/** Himalayas holds about a hundred thousand jobs of all trades, twenty to a page: we ask for ours, newest first. */
export const HIMALAYAS_QUERIES = ["software engineer", "frontend developer", "backend developer", "full stack developer", "mobile developer", "devops engineer", "qa engineer", "data engineer", "data analyst", "machine learning engineer",
  "security engineer", "product manager", "project manager", "business analyst", "product designer", "graphic designer", "digital marketing", "content writer", "technical support", "customer success", "recruiter", "account executive"] as const;

export interface FeedOpts { fetch: Fetch; sleep: (ms: number) => Promise<unknown>; /** Between requests to one site. */ delayMs?: number; /** After "too many requests", longer each time. */ pauseMs?: number; /** Pages to read at most, per query where there are queries. */ pages?: number; /** A free key from himalayas.app/signup/developer. Without one all keyless callers in the world share one daily allowance. */ himalayasKey?: string }

/** Reads a site page by page, so that a big feed never sits in memory whole. Only jobs done at a computer come out. */
export async function* readFeed(source: FeedSource, o: FeedOpts): AsyncGenerator<Job[]> {
  let first = true;
  const get = async (url: string): Promise<unknown> => {
    for (let n = 0; ; n++) {
      if (!first) await o.sleep(o.delayMs ?? 1500);
      first = false;
      const r = await o.fetch(url, source === "himalayas" && o.himalayasKey ? { authorization: `Bearer ${o.himalayasKey}` } : undefined);
      if (r.ok) return r.json();
      // "Come back in six hours" is the end of today's allowance: what we have got so far stays.
      const after = Number(r.headers?.get("retry-after")) * 1000 || 0;
      if (r.status === 429 && after > 300_000) throw new SourceError(source, source, 429, `daily limit reached, free again in ${Math.ceil(after / 3_600_000)} h`);
      if (r.status !== 429 || n === 3) throw new SourceError(source, source, r.status, "feed fetch failed");
      await o.sleep(Math.max(after, (o.pauseMs ?? 60_000) * (n + 1)));
    }
  };
  const ours = (jobs: Job[]) => jobs.filter((j) => isDigital(j.title));
  switch (source) {
    case "himalayas":
      // Most of its jobs are for the US alone, so what is open to people in Ukraine is asked for separately, and first.
      for (const where of ["&country=UA", ""]) for (const q of HIMALAYAS_QUERIES) for (let page = 1; page <= (o.pages ?? (o.himalayasKey ? 3 : 1)); page++) {
        const jobs = parseHimalayas(await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}${where}&sort=recent&page=${page}`));
        if (!jobs.length) break;
        yield ours(jobs);
      }
      return;
    case "remoteok": yield ours(parseRemoteOk(await get("https://remoteok.com/api"))); return;
    case "jobicy":
      for (let page = 1, cursor = ""; page <= (o.pages ?? 30); page++) {
        const body = await get(`https://jobicy.com/api/jobs?count=100${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
        yield ours(parseJobicy(body));
        const next = (body as { nextCursor?: unknown }).nextCursor;
        if (typeof next !== "string" || !next || next === cursor) return;
        cursor = next;
      }
      return;
    case "remotive": yield ours(parseRemotive(await get("https://remotive.com/api/remote-jobs"))); return;
    case "arbeitnow":
      for (let page = 1; page <= (o.pages ?? 10); page++) {
        const jobs = parseArbeitnow(await get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`));
        if (!jobs.length) return;
        yield ours(jobs);
      }
  }
}
