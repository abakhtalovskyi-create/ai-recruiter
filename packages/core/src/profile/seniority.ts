import type { Seniority } from "../types.js";

const RULES: [RegExp, Seniority][] = [
  [/\bintern(ship)?\b/i, "intern"],
  [/\b(director|head of|vp\b|vice president)/i, "director"],
  [/\bengineering manager\b|\bhead of engineering\b/i, "manager"],
  [/\bprincipal\b|\bdistinguished\b/i, "principal"],
  [/\bstaff\b/i, "staff"],
  [/\b(lead|tech lead)\b/i, "lead"],
  [/\b(senior|sr\.?)\b|\biii\b|\b3\b$/i, "senior"],
  [/\b(junior|jr\.?|entry[- ]level|graduate|new grad)\b|^associate (?!director|partner|principal|general)|\bi\b$/i, "junior"],
  [/\b(mid[- ]?level|middle|intermediate)\b|\bii\b|\b2\b$/i, "mid"],
];

export function seniorityFromTitle(title: string): Seniority | undefined {
  for (const [re, s] of RULES) if (re.test(title)) return s;
  return undefined;
}

export const LEVEL: Record<Seniority, number> = {
  intern: 0, junior: 1, mid: 2, senior: 3, lead: 3.5, staff: 4, manager: 4, principal: 5, director: 6,
};

/** Asked years in "5+ years of experience", "3-5 years". Returns the lower bound. */
export function yearsAsked(description: string): number | undefined {
  const m = description.match(/(\d{1,2})\s*(?:\+|-\s*\d{1,2}|–\s*\d{1,2})?\s*(?:\+\s*)?years?(?: of)?(?: [a-z/-]+){0,4} experience/i);
  return m ? Number(m[1]) : undefined;
}
