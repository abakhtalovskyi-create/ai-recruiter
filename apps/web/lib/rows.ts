import { type DigestItem, type Blocker, citiesOf, countryName, jobPlaces, type Job, type MatchResult, type Tier, type ReplyLevel, fitLine, languageName, lightBy, type LightBy, replyLevel, replyLine, skillName, tier, yearsText } from "@air/core";
import { SENIORITY, WORKPLACE, salaryShort } from "./ui";
import type { W } from "@/lib/t";

/** A vacancy as one line of the list: everything the row shows, nothing more, because hundreds go to the browser. */
export interface Row {
  id: string; title: string; company: string; where: string; pay: string | null; level: ReplyLevel; /** What the light speaks of: replies or how recently it opened. */ by: LightBy; apps: number | null; score: number; tier: Tier;
  line: string; /** What is missing, or that nothing is. */ fit: string; age: number; decision?: "apply" | "skip" | "save"; sent?: boolean; /** Somebody the person knows works there. */ friend?: string;
}

const days = (d?: string) => (d ? Math.max(0, Math.floor((Date.now() - Date.parse(d)) / 86_400_000)) : 99);

/** "-HYBRID, Austin TX-", "Atlanta, GA - Hybrid", "bengaluru": only the place, as it is usually written. */
const tidy = (l: string): string => {
  const s = l.replace(/\(?\b(?:hybrid|remote|on-?site|in[- ]office)\b\)?/gi, " ").replace(/\s+/g, " ").replace(/^[\s,;:|/–-]+|[\s,;:|/–-]+$/g, "");
  return s ? (s === s.toLowerCase() ? s.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : s) : l.trim();
};
/** "hybrid, London", "remote, United States": the way of working and the place it is tied to. */
export function whereText(t: W, job: Job): string {
  const p = jobPlaces(job), city = job.workplace === "remote" ? undefined : job.locations.find((l) => citiesOf(l).length);
  const more = job.locations.length > 1 && city ? ` +${job.locations.length - 1}` : "";
  const place = city ? tidy(city) + more : p.world ? "" : p.regions.length ? t(p.regions[0]!) : p.countries.length > 2 ? "" : p.countries.map((c) => countryName(c, t.tag)).join(", ");
  return [job.workplace === "unknown" ? "" : t(WORKPLACE[job.workplace]!).toLowerCase(), place].filter(Boolean).join(", ") || t(WORKPLACE.unknown!).toLowerCase();
}

export function toRow(t: W, { job, match: m }: Pick<DigestItem, "job" | "match">, decision?: Row["decision"], sent?: boolean): Row {
  return {
    id: job.id, title: job.title, company: job.company, where: whereText(t, job), pay: salaryShort(t, job),
    level: replyLevel(job), by: lightBy(job), apps: job.signals?.applications30d ?? null, score: m.score, tier: tier(job, m), line: replyLine(t, job),
    fit: fitLine(t, m, (k) => skillName(t, k)), age: days(job.publishedAt ?? job.firstSeenAt), decision, sent,
  };
}

/** What the vacancy asks for beside skills, next to what the person has. */
export interface Condition { name: string; asks: string; /** What the person has, or a phrase about it when there is nothing to name. */ has: string; named: boolean; ok: boolean | null }
export function conditions(t: W, job: Job, m: MatchResult, p: { years?: number; english?: string; seniority?: string }): Condition[] {
  const out: Condition[] = [], bad = (k: Blocker) => m.blockers.some((b) => b.kind === k), none = t("not stated");
  const years = job.signals?.monthsExperience ? Math.round(job.signals.monthsExperience / 12) : undefined;
  if (years !== undefined) out.push({ name: t("Experience"), asks: years ? t("{years}+ years", { years }) : t("none needed"), has: p.years != null ? yearsText(t, p.years) : none, named: p.years != null, ok: p.years == null ? null : p.years >= years });
  const en = job.signals?.englishLevel?.slice(0, 2).toUpperCase();
  if (en && /^[ABC][12]$/.test(en)) out.push({ name: t("English"), asks: en, has: p.english ?? none, named: !!p.english, ok: p.english ? p.english >= en : null });
  const lang = job.signals?.language;
  if (lang && lang !== "en") out.push({ name: t("Language of the job"), asks: languageName(lang, t.tag), has: bad("speech") ? t("not one of yours") : t("suits you"), named: false, ok: !bad("speech") });
  if (job.workplace !== "unknown") out.push({ name: t("Way of working"), asks: t(WORKPLACE[job.workplace]!).toLowerCase(), has: bad("format") ? t("not one of yours") : t("suits you"), named: false, ok: !bad("format") });
  const where = jobPlaces(job), names = where.world ? t("the whole world") : (where.regions.length ? where.regions.map((r) => t(r)) : where.countries.map((c) => countryName(c, t.tag))).slice(0, 4).join(", ");
  if (names) out.push({ name: t("Open to"), asks: names, has: bad("country") ? t("not your countries") : t("suits you"), named: false, ok: !bad("country") });
  if (bad("city")) out.push({ name: t("City"), asks: job.locations.slice(0, 3).join("; "), has: t("not your city"), named: false, ok: false });
  if (bad("level")) out.push({ name: t("Level"), asks: t("not yours"), has: p.seniority ? t(SENIORITY[p.seniority] ?? p.seniority) : none, named: !!p.seniority, ok: false });
  return out;
}
