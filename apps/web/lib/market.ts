import "server-only";
import { type Job, type LightBy, type Places, type ReplyLevel, COUNTRIES, countryName, lightBy, jobPlaces, replyLevel } from "@air/core";
import { currentJobs } from "./jobs";
import { salary } from "./ui";
import { msg } from "@air/core/src/i18n/t";
import type { W } from "@/lib/t";

/** A vacancy small enough to send hundreds of them to the browser. */
export interface Spot { id: string; t: string; c: string; u: string; l: ReplyLevel; by: LightBy; a: number | null; g: number; s: string | null; /** Days since the last reply. */ p: number | null; /** Days since it was opened. */ d: number | null }

export const FIELDS = [msg("Engineering"), msg("Testing"), msg("Design"), msg("Data & analytics"), msg("Management"), msg("Marketing"), msg("Sales"), "HR", msg("Other")] as const;
const FIELD: [RegExp, number][] = [
  [/\b(qa|test|aqa)/i, 1], [/design|ux|ui\b/i, 2], [/data|analyst|analytics|\bml\b|\bai\b/i, 3], [/project|product|manager|scrum|owner|lead gen/i, 4],
  [/marketing|seo|ppc|content|smm|media/i, 5], [/sales|business dev|account/i, 6], [/\bhr\b|recruit|talent/i, 7],
  [/python|java|node|php|\.net|c#|react|fullstack|full stack|front|back|devops|sre|ruby|golang|\bgo\b|rust|ios|android|flutter|engineer|developer|unity|c\+\+/i, 0],
];
const BY_CATEGORY: Record<string, number> = { "Product Manager": 4, "Project Manager": 4, "Business Analyst": 3, "Data Science": 3, Marketing: 5, Sales: 6, HR: 7, Design: 2, QA: 1, "QA Automation": 1 };
export function fieldOf(j: Pick<Job, "title" | "department">): number {
  const c = j.department ?? "";
  return BY_CATEGORY[c] ?? (c ? FIELD.find(([re]) => re.test(c))?.[1] : undefined) ?? FIELD.find(([re]) => re.test(j.title))?.[1] ?? 8;
}

export const daysSince = (d?: string | null) => (d ? Math.max(0, Math.floor((Date.now() - Date.parse(d)) / 86_400_000)) : null);
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function spot(t: W, j: Job): Spot {
  return { id: j.id, t: cut(j.title, 80), c: cut(j.company, 40), u: j.url, l: replyLevel(j), by: lightBy(j), a: j.signals?.applications30d ?? null, g: fieldOf(j), s: salary(t, j), p: daysSince(j.signals?.lastRespondedAt), d: daysSince(j.publishedAt) };
}

/** Everywhere, for a street that is not limited to one country. */
export const WORLD = "world";
/** A street shorter than this tells nothing, so the whole world is shown instead. */
const ENOUGH = 60, WINDOWS = 1100;
const openTo = (p: Places, country: string) => p.world || p.countries.includes(country);

export interface Count { all: number; lit: number }
export interface Market {
  /** "world" or a country whose people can take these jobs. */ place: string;
  /** The jobs that are drawn, one window each. */ spots: Spot[];
  /** All of them, also those that did not get a window. */ total: Count; fields: Count[];
  /** Places with enough jobs to walk along, by name. */ places: [string, string][];
  /** Names of the countries with the most jobs. */ most: string[];
}

/** Takes turns between companies: one that hires for a hundred seats should not fill the whole house. */
function inTurn(jobs: Job[]): Job[] {
  const by = new Map<string, Job[]>();
  for (const j of jobs) { const c = j.company.toLowerCase(); (by.get(c) ?? by.set(c, []).get(c)!).push(j); }
  const queues = [...by.values()], out: Job[] = [];
  for (let i = 0; out.length < jobs.length; i++) for (const q of queues) if (q[i]) out.push(q[i]!);
  return out;
}

/**
 * The street for one place. When there are more jobs than windows, big fields give up more of them,
 * and each house keeps its own share of lit and dark windows, so the picture stays true.
 */
export async function market(t: W, ask: { chosen?: string | null; guess?: string | null }): Promise<Market> {
  const jobs = await currentJobs(), kept = KEPT.get(jobs) ?? KEPT.set(jobs, new Map()).get(jobs)!, key = [t.tag, t.tz, ask.chosen, ask.guess].join("|"), had = kept.get(key);
  if (had) return had;
  const m = draw(t, ask, jobs);
  if (kept.size < 300) kept.set(key, m);
  return m;
}
/** The same street for everybody from one country, as long as the list of jobs is the same. */
const KEPT = new WeakMap<Job[], Map<string, Market>>();
function draw(t: W, ask: { chosen?: string | null; guess?: string | null }, jobs: Job[]): Market {
  const where = jobs.map((j) => jobPlaces(j)), count = new Map<string, number>(), all = where.filter((p) => p.world).length;
  for (const p of where) if (!p.world) for (const c of p.countries) count.set(c, (count.get(c) ?? 0) + 1);
  const has = (c: string) => (count.get(c) ?? 0) + all, known = (c?: string | null): c is string => !!c && COUNTRIES.includes(c);
  const place = ask.chosen === WORLD ? WORLD : known(ask.chosen) && has(ask.chosen) > 0 ? ask.chosen : known(ask.guess) && has(ask.guess) >= ENOUGH ? ask.guess : WORLD;
  const mine = (place === WORLD ? [...jobs] : jobs.filter((_, i) => openTo(where[i]!, place))).sort((a, b) => (b.publishedAt ?? b.firstSeenAt ?? "").localeCompare(a.publishedAt ?? a.firstSeenAt ?? ""));
  const houses = FIELDS.map(() => [[], [], [], []] as Job[][]);
  for (const j of mine) houses[fieldOf(j)]![replyLevel(j)]!.push(j);
  const size = houses.map((h) => h.reduce((n, l) => n + l.length, 0));
  let k = 40; const quota = (n: number) => Math.min(n, Math.round(k * Math.sqrt(n)));
  while (k > 1 && size.reduce((s, n) => s + quota(n), 0) > WINDOWS) k -= 0.5;
  const spots = houses.flatMap((h, g) => h.flatMap((l) => inTurn(l).slice(0, Math.round((quota(size[g]!) / (size[g] || 1)) * l.length)))).map((j) => spot(t, j));
  const places = [...count.keys()].filter((c) => has(c) >= ENOUGH || c === place || c === ask.guess).map((c): [string, string] => [c, countryName(c, t.tag)]).sort((a, b) => a[1].localeCompare(b[1], t.tag));
  const most = [...count].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => countryName(c, t.tag));
  return { place, spots, places, most, fields: houses.map((h, g) => ({ all: size[g]!, lit: h[3]!.length })), total: { all: mine.length, lit: houses.reduce((n, h) => n + h[3]!.length, 0) } };
}

const SNOW = new Set("US CA GB IE IS NO SE FI DK EE LV LT PL CZ SK HU AT CH DE NL BE LU FR UA MD RO BG RS SI HR BA ME MK AL GE AM KZ KG MN JP KR CN".split(" "));
/** It snows on the street when it is winter where the reader lives. */
export const snowing = (country: string | null, now = new Date()) => [11, 0, 1].includes(now.getUTCMonth()) && (!country || SNOW.has(country));
