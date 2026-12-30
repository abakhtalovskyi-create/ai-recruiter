import "server-only";
import { type Job, type ReplyLevel, replyLevel } from "@air/core";
import { currentJobs } from "./jobs";
import { salary } from "./ui";

/** A vacancy small enough to send hundreds of them to the browser. */
export interface Spot { id: string; t: string; c: string; u: string; l: ReplyLevel; a: number | null; g: number; w: string; s: string | null; p: number | null }

export const FIELDS = ["Розробка", "Тестування", "Дизайн", "Дані й аналітика", "Менеджмент", "Маркетинг", "Продажі", "HR", "Інше"] as const;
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

export function spot(j: Job): Spot {
  return { id: j.id, t: cut(j.title, 80), c: cut(j.company, 40), u: j.url, l: replyLevel(j), a: j.signals?.applications30d ?? null, g: fieldOf(j), w: j.workplace, s: salary(j.salary), p: daysSince(j.signals?.lastRespondedAt) };
}

/** Everything open right now, for the picture on the first page. Newest first when there are too many to draw. */
export async function market(max = 1400): Promise<Spot[]> {
  const jobs = await currentJobs();
  return [...jobs].sort((a, b) => (b.firstSeenAt ?? "").localeCompare(a.firstSeenAt ?? "")).slice(0, max).map(spot);
}
