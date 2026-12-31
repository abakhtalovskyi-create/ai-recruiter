import { z } from "zod";
import { decodeEntities, htmlToText } from "../text.js";
import { type Fetch, SourceError, jobId, yearly } from "./common.js";
import type { Job, JobSignals, Workplace } from "../types.js";

/**
 * Djinni (djinni.co), the main Ukrainian IT job board. No API: we read the public
 * list pages, which carry schema.org JobPosting JSON-LD, and optionally each job
 * page for its publish date and view/application counts. robots.txt allows /jobs/.
 * Be polite: one request at a time with a delay (see `delayMs`).
 */

const StrOrList = z.union([z.string(), z.array(z.string())]).nullish();
const Address = z.object({ addressCountry: StrOrList, addressLocality: StrOrList, addressRegion: StrOrList }).partial();
const Place = z.object({ address: Address.optional() }).partial();

const Posting = z.object({
  identifier: z.union([z.number(), z.string()]),
  title: z.string(),
  url: z.string(),
  description: z.string().default(""),
  datePosted: z.string().optional(),
  validThrough: z.string().optional(),
  category: z.string().optional(),
  industry: z.string().optional(),
  employmentType: z.string().optional(),
  jobLocationType: z.string().optional(),
  jobLocation: z.union([Place, z.array(Place)]).optional(),
  applicantLocationRequirements: z.union([Place, z.array(Place)]).optional(),
  hiringOrganization: z.object({ name: z.string().optional(), sameAs: z.string().nullish() }).partial().optional(),
  experienceRequirements: z.object({ monthsOfExperience: z.number().nullish() }).partial().nullish(),
  baseSalary: z
    .object({
      currency: z.string().optional(),
      value: z.object({ minValue: z.number().nullish(), maxValue: z.number().nullish(), value: z.number().nullish(), unitText: z.string().optional() }).partial(),
    })
    .partial()
    .optional(),
});

const COUNTRY: Record<string, string> = {
  UKR: "Ukraine", POL: "Poland", DEU: "Germany", USA: "United States", GBR: "United Kingdom", CAN: "Canada",
  ROU: "Romania", BGR: "Bulgaria", CZE: "Czechia", SVK: "Slovakia", PRT: "Portugal", ESP: "Spain", NLD: "Netherlands",
  LTU: "Lithuania", LVA: "Latvia", EST: "Estonia", MDA: "Moldova", GEO: "Georgia", ARM: "Armenia", CYP: "Cyprus", ISR: "Israel",
};

const places = (p: unknown): string[] => {
  const arr = Array.isArray(p) ? p : p ? [p] : [];
  return arr.flatMap((x) => {
    const a = (x as z.infer<typeof Place>).address ?? {};
    const list = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
    const country = list(a.addressCountry).map((c) => COUNTRY[c] ?? c).at(0) ?? list(a.addressRegion).at(0);
    const cities = list(a.addressLocality);
    if (cities.length) return cities.map((c) => (country ? `${c}, ${country}` : c));
    return country ? [country] : [];
  });
};

/** Extra facts shown on the list card but not in the JSON-LD. */
function cardFacts(html: string): Map<string, { tags: string[]; band?: number; confirmed: boolean }> {
  const out = new Map<string, { tags: string[]; band?: number; confirmed: boolean }>();
  for (const block of html.split("job-item py-2 border-bottom").slice(1)) {
    const id = block.match(/href="\/jobs\/(\d+)-/)?.[1];
    if (!id) continue;
    const tags = [...block.matchAll(/<span class="d-inline-flex align-items-center gap-1 text-nowrap">([\s\S]*?)<\/span>/g)]
      .map((m) => decodeEntities(m[1]!.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const band = block.match(/title="Salary level[^"]*"\s*>\s*(\$+)\s*</)?.[1]?.length;
    out.set(id, { tags, band, confirmed: /confirmed hires/i.test(block) });
  }
  return out;
}

function workplaceOf(locType: string | undefined, tags: string[]): Workplace {
  const t = tags.join(" ").toLowerCase();
  if (/hybrid|office\/remote|гібрид/.test(t)) return "hybrid";
  if (/full remote|віддалено/.test(t) || locType === "TELECOMMUTE") return "remote";
  if (/\boffice\b|офіс/.test(t)) return "onsite";
  return "unknown";
}

export function parseDjinniList(html: string): Job[] {
  const cards = cardFacts(html);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => {
    try {
      const v = JSON.parse(m[1]!);
      return Array.isArray(v) ? v : [v];
    } catch {
      return [];
    }
  });
  return ld
    .filter((x) => x && x["@type"] === "JobPosting")
    .flatMap((raw) => {
      const r = Posting.safeParse(raw);
      return r.success ? [r.data] : []; // one odd posting must not drop the page
    })
    .map((p) => {
      const ext = String(p.identifier);
      const card = cards.get(ext) ?? { tags: [], confirmed: false };
      const sal = p.baseSalary?.value;
      const unit = p.baseSalary?.value?.unitText;
      const min = sal?.minValue ?? sal?.value ?? undefined;
      const max = sal?.maxValue ?? sal?.value ?? undefined;
      const english = card.tags.find((t) => /^English\b/i.test(t))?.replace(/^English\s*-\s*/i, "");
      const company = p.hiringOrganization?.name ?? "Unknown";
      const signals: JobSignals = {
        monthsExperience: p.experienceRequirements?.monthsOfExperience ?? undefined,
        englishLevel: english,
        salaryBand: card.band,
        confirmedHires: card.confirmed,
        bumpedAt: p.datePosted,
        industry: p.industry,
        agency: /recruit|staffing|talent|agency|агенц|кадров/i.test(`${company} ${p.industry ?? ""}`),
      };
      return {
        id: jobId("djinni", "djinni", ext),
        source: "djinni" as const,
        board: "djinni",
        externalId: ext,
        company,
        title: decodeEntities(p.title).trim(),
        url: p.url,
        applyUrl: p.url,
        locations: ((all) => all.filter((l) => !all.some((o) => o !== l && o.endsWith(`, ${l}`))))([...new Set([...places(p.jobLocation), ...places(p.applicantLocationRequirements)])]),
        workplace: workplaceOf(p.jobLocationType, card.tags),
        department: p.category,
        employmentType: p.employmentType,
        salary: min || max ? { min: yearly(min, unit), max: yearly(max, unit), currency: p.baseSalary?.currency, period: "year" as const } : undefined,
        description: htmlToText(p.description),
        // The list only gives the last "raise" date; detail pages carry the first publication.
        updatedAt: p.datePosted,
        signals,
      };
    });
}

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

/** Djinni prints Kyiv time without saying so. */
function kyivTime(y: number, mo: number, d: number, h: number, mi: number): string {
  const as = Date.UTC(y, mo - 1, d, h, mi);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", hour: "2-digit", hourCycle: "h23" }).format(as));
  const shift = (hour - new Date(as).getUTCHours() + 24) % 24;
  return new Date(as - shift * 3_600_000).toISOString();
}

type DetailSignals = Pick<JobSignals, "views30d" | "applications30d" | "viewsTotal" | "applicationsTotal" | "responseActivity" | "lastRespondedAt">;

/** Reads "Published 17 November · Updated 23 December · Last 30 days: 264 views · 5 applications · All time: 311 views · 14 applications". */
export function parseDjinniDetail(html: string, now: Date): DetailSignals & { publishedAt?: string } {
  const text = decodeEntities(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
  const out: ReturnType<typeof parseDjinniDetail> = {};
  const pub = text.match(/Published (\d{1,2}) ([A-Za-z]+)(?: (20\d{2})(?!\d| ?views?\b))?/); // "Published 7 December 1195 views": not a year
  if (pub && MONTHS[pub[2]!.toLowerCase()]) {
    const m = MONTHS[pub[2]!.toLowerCase()]!;
    let y = pub[3] ? Number(pub[3]) : now.getUTCFullYear();
    if (!pub[3] && (m > now.getUTCMonth() + 1 || (m === now.getUTCMonth() + 1 && Number(pub[1]) > now.getUTCDate() + 1))) y -= 1; // "17 November" read in January
    out.publishedAt = new Date(Date.UTC(y, m - 1, Number(pub[1]))).toISOString();
  }
  const last = text.match(/Last 30 days:\s*([\d,]+) views?\s*·\s*([\d,]+) applications?/i);
  const all = text.match(/All time:\s*([\d,]+) views?\s*·\s*([\d,]+) applications?/i);
  const n = (s: string) => Number(s.replace(/,/g, ""));
  if (last) Object.assign(out, { views30d: n(last[1]!), applications30d: n(last[2]!) });
  if (all) Object.assign(out, { viewsTotal: n(all[1]!), applicationsTotal: n(all[2]!) });
  if (!last && !all) {
    // Young postings show one unlabelled line: "358 views · 56 applications".
    const one = text.match(/([\d,]+) views?\s*·\s*([\d,]+) applications?/i);
    if (one) {
      Object.assign(out, { viewsTotal: n(one[1]!), applicationsTotal: n(one[2]!) });
      const age = out.publishedAt ? (now.getTime() - Date.parse(out.publishedAt)) / 86_400_000 : Infinity;
      if (age <= 30) Object.assign(out, { views30d: n(one[1]!), applications30d: n(one[2]!) });
    }
  }
  const act = text.match(/Response activity:\s*(Very high|High|Medium|Low|Very low)/i);
  if (act) out.responseActivity = act[1];
  const resp = html.match(/title="(\d{1,2}):(\d{2}) (\d{2})\.(\d{2})\.(\d{4})"[^>]*>\s*<span class="dot[^"]*"><\/span>\s*Last responded/);
  if (resp) out.lastRespondedAt = kyivTime(+resp[5]!, +resp[4]!, +resp[3]!, +resp[1]!, +resp[2]!);
  return out;
}

export interface DjinniQuery {
  /** Djinni's own keyword, e.g. "Python", "JavaScript", "Product Manager". */
  primaryKeyword?: string;
  pages?: number;
  /** Fetch each job page for publish date and views/applications. */
  details?: boolean;
  delayMs?: number;
  now?: Date;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function djinni(q: DjinniQuery, fetch: Fetch): Promise<Job[]> {
  const pages = q.pages ?? 1, delay = q.delayMs ?? 1000, now = q.now ?? new Date();
  const seen = new Map<string, Job>();
  for (let page = 1; page <= pages; page++) {
    const params = new URLSearchParams();
    if (q.primaryKeyword) params.set("primary_keyword", q.primaryKeyword);
    if (page > 1) params.set("page", String(page));
    const url = `https://djinni.co/jobs/${params.size ? `?${params}` : ""}`;
    const res = await fetch(url);
    if (!res.ok) throw new SourceError("djinni", q.primaryKeyword ?? "all", res.status, "list fetch failed");
    const jobs = parseDjinniList(await res.text());
    if (!jobs.length) break;
    for (const j of jobs) seen.set(j.id, j);
    if (page < pages) await sleep(delay);
  }
  if (q.details) {
    for (const j of seen.values()) {
      await sleep(delay);
      const res = await fetch(j.url);
      if (!res.ok) continue;
      const d = parseDjinniDetail(await res.text(), now);
      j.publishedAt = d.publishedAt ?? j.publishedAt;
      const { publishedAt: _p, ...sig } = d;
      j.signals = { ...j.signals, ...sig };
    }
  }
  return [...seen.values()];
}

/** One vacancy page: the posting itself plus its counters. Undefined when the page is not a vacancy. */
export function djinniPosting(html: string, now: Date): Job | undefined {
  const [job] = parseDjinniList(html);
  if (!job) return undefined;
  const { publishedAt, ...sig } = parseDjinniDetail(html, now);
  return { ...job, publishedAt: publishedAt ?? job.publishedAt, signals: { ...job.signals, ...sig } };
}
