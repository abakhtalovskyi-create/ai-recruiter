import { readTitle } from "../profile/roles.js";
import type { Seniority } from "../types.js";

/**
 * How long a search takes, and when a week of it counts. The weeks come from the DOU survey of 2026
 * (median search 11 weeks, 5 for analysts and DevOps, 21 for managers and game artists), doubled so that
 * most people who do find a job are inside. Design and the additions are our own assumptions.
 */
export const WEEK_GOAL = 5;
/** Share of weeks that has to count. */
export const ENOUGH = 0.8;
export const PAUSE_DAYS = 28;
/** Jobs in 30 days that are enough for five precise applications a week. */
export const MARKET_ENOUGH = 20;
/** Below this there is not even one a week: another direction comes first. */
export const MARKET_EMPTY = 5;

const QUICK = new Set(["analyst", "ba", "ds", "de", "devops", "support"]);
const LEADING = new Set<Seniority>(["manager", "principal", "director"]);

export function termWeeks(role: string, o: { seniority?: Seniority; country?: string | null; changed?: boolean } = {}): number {
  const { roles } = readTitle(role), kinds = (k: string) => roles.get(k) ?? new Set<string>();
  const base = (o.seniority && LEADING.has(o.seniority)) || kinds("design").has("art") ? 42
    : roles.has("design") ? 30
    : [...roles.keys()].some((k) => QUICK.has(k)) || kinds("hr").has("recruiter") ? 12 : 22;
  return base + (o.country === "UA" ? 0 : 4) + (o.changed ? 8 : 0);
}

export const neededWeeks = (term: number, enough = ENOUGH) => Math.ceil(term * enough - 1e-9);

export interface WeekFacts { /** Applications sent. */ sent: number; /** How many were asked for. */ target: number; /** The step of the week is done. */ step: boolean }
export const weekCounts = (w: WeekFacts) => w.step && w.sent >= w.target;
/** We ask for five, or for as many as we could show. */
export const weekTarget = (sent: number, left: number) => Math.min(WEEK_GOAL, sent + left);

export interface Score { counted: number; needed: number; /** Weeks that may still be missed. */ spare: number; kept: boolean }
/** Where the person stands: weeks that are over, and how many of the term have already passed. */
export function score(counted: number, passed: number, term: number, enough = ENOUGH): Score {
  const needed = neededWeeks(term, enough), missed = passed - counted;
  return { counted, needed, spare: Math.max(0, term - needed - missed), kept: missed <= term - needed };
}

/** What the search was open to. The goal of a week stays at five once somebody narrows it. */
export interface Width { roles: string[]; workplaces: string[]; countries: string[]; cities: string[]; floor: number | null; currency: string | null }
const lost = (was: string[], now: string[]) => was.some((x) => !now.includes(x));
export function narrower(was: Width, now: Width): boolean {
  // No way of working chosen means any; no city means ready to move.
  const shrunk = (a: string[], b: string[]) => b.length > 0 && (!a.length || lost(a, b));
  return lost(was.roles, now.roles) || lost(was.countries, now.countries) || shrunk(was.workplaces, now.workplaces) || shrunk(was.cities, now.cities)
    || (now.floor != null && (was.floor == null || was.currency !== now.currency || now.floor > was.floor));
}
