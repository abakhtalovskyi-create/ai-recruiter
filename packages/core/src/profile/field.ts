import type { Job } from "../types.js";
import { ROLES, readTitle } from "./roles.js";

/** The houses of the street, by number: engineering, testing, design, data, management, marketing, sales, HR, everything else. */
const HOUSE: Record<string, number> = { qa: 1, hr: 7, design: 2, ba: 3, analyst: 3, ds: 3, de: 3, devops: 0, security: 0, architect: 0, product: 4, project: 4, ops: 4, ceo: 4, marketing: 5, sales: 6, support: 8, finance: 8, writer: 8, assistant: 8 };
const ORDER = [...new Set(["qa", "hr", ...Object.keys(ROLES)])];
const DEPARTMENT: [RegExp, number][] = [
  [/\b(qa|test|aqa)/i, 1], [/design|\bux|\bui\b/i, 2], [/data\b|analyst|analytics|\bml\b|\bai\b/i, 3], [/project|product|manager|scrum|owner|lead gen/i, 4],
  [/marketing|seo|ppc|content|smm|media/i, 5], [/sales|business dev|account/i, 6], [/\bhr\b|recruit|talent/i, 7],
  [/python|java|node|php|\.net|c#|react|fullstack|full stack|front|back|devops|sre|ruby|golang|\bgo\b|rust|ios|android|flutter|engineer|developer|unity|c\+\+/i, 0],
];
const CATEGORY: Record<string, number> = { "Product Manager": 4, "Project Manager": 4, "Business Analyst": 3, "Data Science": 3, Marketing: 5, Sales: 6, HR: 7, Design: 2, QA: 1, "QA Automation": 1 };
const guess = (s: string) => DEPARTMENT.find(([re]) => re.test(s))?.[1];

/**
 * Which house a job lives in. The title speaks first, because people look for a job and not for a department:
 * a developer hired by the recruiting team is still a developer. The department only helps when the title says nothing.
 */
export function fieldOf(j: Pick<Job, "title" | "department">): number {
  const read = readTitle(j.title), role = ORDER.find((r) => read.roles.has(r)), c = j.department ?? "", by = c ? CATEGORY[c] ?? guess(c) : undefined;
  if (role) return HOUSE[role] ?? 8;
  if (read.software) return 0;
  // "Solutions Engineer" in a sales team sells.
  if (read.dev) return by === 6 ? 6 : 0;
  return by ?? guess(j.title) ?? 8;
}
