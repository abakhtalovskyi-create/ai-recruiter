import type { Fact } from "../types.js";
import { extractSkills } from "./skills.js";
import { seniorityFromTitle } from "./seniority.js";

/**
 * What can be read from a CV at once, without a model: good enough to fill in the search
 * form while the full reading runs. Everything here is a suggestion the person can change.
 */
export interface QuickRead { roles: string[]; seniority?: string; english?: string; skills: string[] }

const ROLE = /\b((?:python|java|javascript|node(?:\.?js)?|react(?:\.?js)?|angular|vue|php|\.net|c#|c\+\+|golang|go|ruby|scala|kotlin|swift|ios|android|flutter|front[- ]?end|back[- ]?end|full[- ]?stack|web|mobile|software|data|ml|machine learning|devops|cloud|security|unity|qa|aqa|automation|manual|test|ui\/ux|ux\/ui|ux|ui|product|graphic|motion|web|business|system|marketing|project|account|sales|customer success|support|seo|smm|ppc|content|hr)\s+(?:automation\s+)?(?:developer|engineer|designer|analyst|scientist|manager|tester|lead|specialist|owner|architect|administrator))\b/gi;

const nice = (s: string) => s.replace(/\s+/g, " ").trim().split(" ").map((w) => (/^(qa|aqa|ui\/ux|ux\/ui|ux|ui|php|ios|seo|smm|ppc|hr|ml|\.net)$/i.test(w) ? (w.toLowerCase() === "ios" ? "iOS" : w.toUpperCase()) : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

export function quickRead(text: string): QuickRead {
  const head = text.slice(0, 1500), seen = new Map<string, number>();
  for (const m of text.matchAll(ROLE)) { const r = nice(m[1]!); seen.set(r, (seen.get(r) ?? 0) + (m.index < 300 ? 5 : 1)); }
  const roles = [...seen].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([r]) => r);
  const en = text.match(/(?:english|англійськ\p{L}*|английск\p{L}*)[^\n]{0,40}?\b([ABC][12])\b/iu)?.[1]?.toUpperCase()
    ?? (/(?:english|англійськ\p{L}*)[^\n]{0,30}(?:upper|вище середнього)/iu.test(text) ? "B2" : /(?:english|англійськ\p{L}*)[^\n]{0,30}(?:intermediate|середній)/iu.test(text) ? "B1" : undefined);
  return { roles, seniority: head.split("\n").map(seniorityFromTitle).find(Boolean), english: en, skills: extractSkills(text) };
}

const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const numbers = (s: string) => s.match(/\d+(?:[.,]\d+)?/g) ?? [];

/** Why a fact deserves a second look: its quote is not in the CV, or it has a number the CV does not. */
export function doubt(f: Pick<Fact, "text" | "evidence">, cv: string): "quote" | "number" | null {
  if (f.evidence.some((e) => e.type === "user_answer")) return null;
  const quote = f.evidence.find((e) => e.type === "cv")?.ref ?? "";
  if (!quote || !flat(cv).includes(flat(quote))) return "quote";
  const known = new Set(numbers(cv));
  return numbers(f.text).some((n) => !known.has(n)) ? "number" : null;
}
