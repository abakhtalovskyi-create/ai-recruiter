import { z } from "zod";
import { htmlToText } from "../text.js";
import type { Job } from "../types.js";
import { SourceError, guessWorkplace, jobId, salaryFromText } from "./common.js";

/**
 * Jooble's official REST API (a partner key from jooble.org/api/about).
 * POST {base}{key} with {keywords, location, page}; Ukraine is ua.jooble.org.
 * Jooble aggregates other boards, so `source` on each job is the original site;
 * we keep Jooble's own link because that is what the terms allow us to show.
 * Shape checked against the public docs, not yet against a live key.
 */
const Item = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  title: z.string(),
  location: z.string().optional().default(""),
  snippet: z.string().optional().default(""),
  salary: z.string().optional().default(""),
  source: z.string().optional().default(""),
  type: z.string().optional().default(""),
  link: z.string(),
  company: z.string().optional().default(""),
  updated: z.string().optional(),
});
const Res = z.object({ totalCount: z.number().optional(), jobs: z.array(z.unknown()) });

/** "25 000 – 40 000 грн", "від 1500 $", "$2000-3000" → yearly, in the stated currency. */
export function joobleSalary(text: string): Job["salary"] {
  const t = text.replace(/\u00a0/g, " ");
  const cur = /грн|uah|₴/i.test(t) ? "UAH" : /\$|usd|дол/i.test(t) ? "USD" : /€|eur/i.test(t) ? "EUR" : undefined;
  if (!cur) return undefined;
  const nums = [...t.matchAll(/\d[\d ]{2,}/g)].map((m) => Number(m[0].replace(/ /g, ""))).filter((n) => n >= 100);
  if (!nums.length) return undefined;
  const hourly = /год|hour/i.test(t);
  const k = hourly ? 2080 : 12; // Ukrainian boards quote monthly pay unless it says hourly
  const [a, b] = nums.length > 1 ? [nums[0]!, nums[1]!] : /від|from/i.test(t) ? [nums[0]!, undefined] : [undefined, nums[0]!];
  return { min: a != null ? a * k : undefined, max: b != null ? b * k : undefined, currency: cur, period: "year" };
}

export type Post = (url: string, body: unknown) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function parseJooble(body: unknown): Job[] {
  const res = Res.parse(body);
  const out: Job[] = [];
  for (const raw of res.jobs) {
    const r = Item.safeParse(raw);
    if (!r.success) continue;
    const j = r.data;
    const text = htmlToText(j.snippet);
    out.push({
      id: jobId("jooble", "jooble", j.id), source: "jooble", board: "jooble", externalId: j.id,
      company: j.company || j.source || "—", title: htmlToText(j.title), url: j.link,
      locations: j.location ? [j.location] : [],
      workplace: /віддален|дистанційн|remote/i.test(`${j.type} ${j.location} ${j.title}`) ? "remote" : guessWorkplace(j.location, j.title, text),
      employmentType: j.type || undefined,
      salary: j.salary ? joobleSalary(j.salary) ?? salaryFromText(j.salary) : undefined,
      description: text,
      updatedAt: j.updated && !Number.isNaN(Date.parse(j.updated)) ? new Date(j.updated).toISOString() : undefined,
      publishedAt: j.updated && !Number.isNaN(Date.parse(j.updated)) ? new Date(j.updated).toISOString() : undefined,
      signals: { agency: /recruit|staffing|agency|агенц|кадров/i.test(j.company) || undefined },
    });
  }
  return out;
}

export async function jooble(q: { keywords: string; location?: string; pages?: number; key: string; base?: string }, post: Post): Promise<Job[]> {
  const base = q.base ?? "https://ua.jooble.org/api/";
  const seen = new Map<string, Job>();
  for (let page = 1; page <= (q.pages ?? 3); page++) {
    const r = await post(`${base}${q.key}`, { keywords: q.keywords, location: q.location ?? "", page: String(page) });
    if (!r.ok) throw new SourceError("jooble", q.keywords, r.status, "search failed");
    const jobs = parseJooble(await r.json());
    if (!jobs.length) break;
    for (const j of jobs) seen.set(j.id, j);
  }
  return [...seen.values()];
}
