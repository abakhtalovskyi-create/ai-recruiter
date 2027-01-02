import { match } from "../score/match.js";
import { ghostScore } from "../score/ghost.js";
import { LEVEL } from "../profile/seniority.js";
import { ROLE_CHOICES } from "../profile/roles.js";
import { titleFits } from "../score/fits.js";
import type { Job, ProofProfile, Seniority } from "../types.js";
import { MARKET_EMPTY, MARKET_ENOUGH } from "./term.js";

/** One occupation as the market sees this person in it. */
export interface Direction {
  role: string;
  /** Live jobs of the last 30 days that are open to them: country, city, language, way of working, level. */
  jobs: number;
  /** How much of what those jobs ask for the person already has, 0 to 1. */
  near: number;
  has: string[];
  lacks: { skill: string; jobs: number }[];
  /** Applications for a typical job in 30 days, where the board counts them. */
  queue?: number;
}
export type Market = "enough" | "narrow" | "empty";
export const marketOf = (jobs: number): Market => (jobs >= MARKET_ENOUGH ? "enough" : jobs >= MARKET_EMPTY ? "narrow" : "empty");

const WINDOW = 30 * 86_400_000;
const top = (xs: string[]) => { const m = new Map<string, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
/** Where a person begins in an occupation that is new to them. */
export const levelDown = (s?: Seniority): Seniority | undefined => (s && LEVEL[s] >= 2 ? DOWN[s] : s);
const DOWN: Partial<Record<Seniority, Seniority>> = { mid: "junior", senior: "mid", lead: "mid", staff: "senior", manager: "senior", principal: "senior", director: "manager" };

export function measure(p: ProofProfile, role: string | string[], jobs: Job[], now: Date): Direction {
  const roles = [role].flat(), q: ProofProfile = { ...p, targetRoles: roles };
  const has: string[] = [], lacks: string[] = [], queue: number[] = [];
  let n = 0;
  for (const j of jobs) {
    const at = j.publishedAt ?? j.firstSeenAt;
    if (at && +now - Date.parse(at) > WINDOW) continue;
    const m = match(q, j, { quick: true });
    if (!m.eligible || ghostScore(j, { now }).band === "high") continue;
    n++; has.push(...m.matched); lacks.push(...m.missing);
    if (j.signals?.applications30d != null) queue.push(j.signals.applications30d);
  }
  queue.sort((a, b) => a - b);
  return {
    role: roles[0] ?? "", jobs: n, near: has.length + lacks.length ? has.length / (has.length + lacks.length) : 0,
    has: top(has).slice(0, 4).map(([k]) => k), lacks: top(lacks).slice(0, 3).map(([skill, k]) => ({ skill, jobs: k })),
    ...(queue.length >= 5 && { queue: queue[Math.floor((queue.length - 1) / 2)]! }),
  };
}

/** Fewer jobs than this say nothing about what an occupation asks for. */
const SAMPLE = 5;
/** A neighbour is an occupation where the person has at least this part of what they have in their own. */
const NEAR = 0.4;

/**
 * Where else the same skills are wanted. A newcomer starts a level lower, and neither their
 * years nor their present salary are held against the jobs of another occupation.
 */
export function neighbours(p: ProofProfile, jobs: Job[], now: Date, max = 3): { own: Direction; others: Direction[] } {
  const own = measure(p, p.targetRoles, jobs, now);
  const guest: ProofProfile = { ...p, seniority: levelDown(p.seniority), yearsExperience: undefined, salaryFloor: undefined };
  // A role that is already searched for brings mostly the same jobs, so it is not another direction.
  const mine = jobs.filter((j) => titleFits(p, j)), ids = new Set(mine.map((j) => j.id));
  const others = ROLE_CHOICES.flatMap((f) => f.roles).filter((r) => !p.targetRoles.includes(r)).map((r) => measure(guest, r, jobs.filter((j) => !ids.has(j.id)), now))
    .filter((d) => d.jobs >= SAMPLE && d.has.length > 1 && d.near >= Math.max(0.1, own.near * NEAR));
  // Close first, but ten times more jobs are worth a few more things to learn.
  const worth = (d: Direction) => d.near * Math.log2(1 + d.jobs);
  return { own, others: others.sort((a, b) => worth(b) - worth(a)).slice(0, max) };
}
