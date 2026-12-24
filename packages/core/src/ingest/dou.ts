import { decodeEntities, htmlToText } from "../text.js";
import { type Fetch, SourceError, jobId } from "./common.js";
import type { Job, Workplace } from "../types.js";

/**
 * DOU (jobs.dou.ua) vacancy RSS, one feed per category, ~25 newest items each.
 * DOU's terms forbid automated collection without consent and license content
 * CC BY-NC-SA: fine for a research test, needs DOU's written consent for the product.
 * Title format: "<title> в <company>, <city>, <city>, за кордоном, віддалено, $1000–2000".
 */

const tag = (item: string, name: string) => {
  const m = item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  if (!m) return "";
  return m[1]!.replace(/^<!\[CDATA\[|\]\]>$/g, "");
};

export function parseDouTitle(raw: string): { title: string; company: string; cities: string[]; abroad: boolean; remote: boolean; salary?: { min: number; max: number } } {
  const t = decodeEntities(raw).trim();
  const at = t.lastIndexOf(" в ");
  if (at < 0) return { title: t, company: "Unknown", cities: [], abroad: false, remote: false };
  const [company = "Unknown", ...rest] = t.slice(at + 3).split(/,\s*/);
  let salary: { min: number; max: number } | undefined;
  const cities: string[] = [];
  let abroad = false, remote = false;
  for (const part of rest) {
    const s = part.match(/^\$(\d+)\s*[–-]\s*(\d+)$/) ?? part.match(/^до \$(\d+)$/);
    if (s) salary = s[2] ? { min: Number(s[1]), max: Number(s[2]) } : { min: 0, max: Number(s[1]) };
    else if (/^від \$(\d+)$/.test(part)) salary = { min: Number(part.match(/\d+/)![0]), max: 0 };
    else if (part === "за кордоном") abroad = true;
    else if (part === "віддалено") remote = true;
    else if (part) cities.push(part);
  }
  return { title: t.slice(0, at).trim(), company: company.trim(), cities, abroad, remote, salary };
}

export function parseDouRss(xml: string, category: string): Job[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const it = m[1]!;
    const link = decodeEntities(tag(it, "link")).replace(/\?utm_source=jobsrss$/, "");
    const ext = link.match(/vacancies\/(\d+)/)?.[1] ?? link;
    const p = parseDouTitle(tag(it, "title"));
    const workplace: Workplace = p.remote && p.cities.length ? "hybrid" : p.remote ? "remote" : p.cities.length ? "onsite" : "unknown";
    const pub = tag(it, "pubDate");
    return {
      id: jobId("dou", "dou", ext),
      source: "dou" as const,
      board: "dou",
      externalId: ext,
      company: p.company,
      title: p.title,
      url: link,
      locations: [...p.cities.map((c) => `${c}, Ukraine`), ...(p.abroad ? ["Abroad"] : []), ...(p.remote ? ["Remote"] : [])],
      // "Київ, віддалено" means either; we keep it as hybrid so office-only seekers still see it.
      workplace,
      department: category,
      // DOU salaries are monthly USD.
      salary: p.salary ? { min: p.salary.min ? p.salary.min * 12 : undefined, max: p.salary.max ? p.salary.max * 12 : undefined, currency: "USD", period: "year" as const } : undefined,
      description: htmlToText(tag(it, "description")),
      publishedAt: pub ? new Date(pub).toISOString() : undefined,
    };
  });
}

export async function dou(q: { category: string }, fetch: Fetch): Promise<Job[]> {
  const res = await fetch(`https://jobs.dou.ua/vacancies/feeds/?category=${encodeURIComponent(q.category)}`);
  if (!res.ok) throw new SourceError("dou", q.category, res.status, "feed fetch failed");
  return parseDouRss(await res.text(), q.category);
}
