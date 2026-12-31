import { type DigestItem, type Job, type MatchResult, type Tier, type ReplyLevel, fitLine, plural, replyLevel, replyLine, skillName, tier, yearsText } from "@air/core";
import { WORKPLACE, salary } from "./ui";

/** A vacancy as one line of the list: everything the row shows, nothing more, because hundreds go to the browser. */
export interface Row {
  id: string; title: string; company: string; where: string; pay: string | null; level: ReplyLevel; apps: number | null; score: number; tier: Tier;
  line: string; /** What is missing, or that nothing is. */ fit: string; age: number; decision?: "apply" | "skip" | "save"; sent?: boolean;
}

const days = (d?: string) => (d ? Math.max(0, Math.floor((Date.now() - Date.parse(d)) / 86_400_000)) : 99);

export function toRow({ job, match: m }: Pick<DigestItem, "job" | "match">, decision?: Row["decision"], sent?: boolean): Row {
  return {
    id: job.id, title: job.title, company: job.company, where: WORKPLACE[job.workplace]!.toLowerCase(), pay: salary(job.salary)?.replace(" на місяць", "") ?? null,
    level: replyLevel(job), apps: job.signals?.applications30d ?? null, score: m.score, tier: tier(job, m), line: replyLine(job),
    fit: fitLine(m, skillName), age: days(job.publishedAt ?? job.firstSeenAt), decision, sent,
  };
}

/** What the vacancy asks for beside skills, next to what the person has. */
export function conditions(job: Job, m: MatchResult, p: { years?: number; english?: string; seniority?: string }): { name: string; asks: string; has: string; ok: boolean | null }[] {
  const out: { name: string; asks: string; has: string; ok: boolean | null }[] = [], bad = (s: string) => m.blockers.some((b) => b.startsWith(s));
  const years = job.signals?.monthsExperience ? Math.round(job.signals.monthsExperience / 12) : undefined;
  if (years !== undefined) out.push({ name: "Досвід", asks: years ? `від ${years} ${plural(years, "року", "років", "років")}` : "без досвіду", has: p.years != null ? yearsText(p.years) : "не вказано", ok: p.years == null ? null : p.years >= years });
  const en = job.signals?.englishLevel?.slice(0, 2).toUpperCase();
  if (en && /^[ABC][12]$/.test(en)) out.push({ name: "Англійська", asks: en, has: p.english ?? "не вказано", ok: p.english ? p.english >= en : null });
  if (job.workplace !== "unknown") out.push({ name: "Формат", asks: WORKPLACE[job.workplace]!.toLowerCase(), has: bad("Формат") ? "не з твоїх умов" : "тобі підходить", ok: !bad("Формат") });
  if (bad("Рівень")) out.push({ name: "Рівень", asks: "інший за твій", has: p.seniority ?? "", ok: false });
  return out;
}
