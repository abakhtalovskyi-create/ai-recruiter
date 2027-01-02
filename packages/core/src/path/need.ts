import { type T, msg } from "../i18n/t.js";
import type { Market } from "./directions.js";

/** The first talk: why a job is needed, before what job. Everything is optional except the reason. */
export const WHY_NOW = {
  lost: msg("I’m out of work"), soon: msg("I may lose my job soon"), money: msg("I need to earn more"), stuck: msg("I’ve stopped growing"), worn: msg("I’m worn out where I am"),
  fading: msg("My occupation is less needed"), first: msg("It’s my first job in this field"), back: msg("I’m coming back after a break"),
} as const;
export const MATTERS = { money: msg("money"), stable: msg("stability"), growth: msg("growth"), people: msg("the team"), free: msg("free schedule"), meaning: msg("what the product is for") } as const;
export const OPEN_TO = { stay: msg("No, only my own occupation"), near: msg("Yes, if it’s close to what I can do"), any: msg("Yes, I want another occupation") } as const;
export const HOURS = [3, 6, 10, 20] as const;
/** By when the job is needed, in weeks. 0: no hurry. */
export const BY_WEEKS = [4, 12, 26, 0] as const;

export interface Need {
  why: keyof typeof WHY_NOW;
  by: (typeof BY_WEEKS)[number];
  hours: (typeof HOURS)[number];
  open: keyof typeof OPEN_TO;
  matters: (keyof typeof MATTERS)[];
  /** What must not happen again, in the person's words. */
  never: string;
}

const one = <K extends string>(o: Record<K, string>, v: unknown): K | undefined => (typeof v === "string" && Object.hasOwn(o, v) ? (v as K) : undefined);
/** Answers from a form, or null while the reason is missing. */
export function readNeed(x: Record<string, unknown>): Need | null {
  const why = one(WHY_NOW, x.why);
  if (!why) return null;
  const num = <N extends number>(all: readonly N[], v: unknown, d: N) => all.find((n) => String(n) === String(v)) ?? d;
  return {
    why, by: num(BY_WEEKS, x.by, 12), hours: num(HOURS, x.hours, 6), open: one(OPEN_TO, x.open) ?? "near",
    matters: [...new Set([x.matters].flat().map((m) => one(MATTERS, m)).filter((m) => !!m))].slice(0, 3) as Need["matters"],
    never: typeof x.never === "string" ? x.never.trim().replace(/\s+/g, " ").slice(0, 300) : "",
  };
}

/** Roughly what a precise application takes together with its letter. */
const HOURS_PER_APPLICATION = 0.75;

/** What follows from the answers. Each line changes something the person does, otherwise it is not here. */
export function needAdvice(t: T, n: Need, o: { market: Market; weeks: number; /** Ways of working, countries or cities can still be added. */ canWiden: boolean }): string[] {
  const out: string[] = [];
  if (o.market === "empty") out.push(t("There are almost no open jobs in your direction right now. Sending more applications won’t change that: first we widen the search or pick another direction below."));
  else if (o.market === "narrow") out.push(t("There are open jobs, but fewer than five a week. Keep your direction and add a neighbouring one to it."));
  if (n.by && n.by < o.weeks) out.push(t("You need a job in {by} weeks, and in your direction we plan for up to {weeks}. {tip}", { by: n.by, weeks: o.weeks, tip: o.canWiden ? t("To be on time, open the search wider now, not in a month.") : t("Look for a part-time or contract job alongside, so you don’t have to take the first offer.") }));
  if (n.why === "lost" || n.why === "soon") out.push(t("Before anything else, write to five people you have worked with. An introduction skips the queue that every open job has."));
  if (n.why === "money") out.push(t("Don’t name a figure first. Look at the range in your report before the first call."));
  if (n.why === "worn") out.push(t("Ask about overtime and on-call in the first call, before the test task."));
  if (n.why === "back") out.push(t("Say in one line of the CV what the break was and that it’s over. Silence about it raises more questions."));
  if (n.why === "first") out.push(t("Without paid experience, two finished projects you can show do its work. The plan begins with them."));
  const fit = Math.floor((n.hours - 1) / HOURS_PER_APPLICATION);
  if (fit < 5) out.push(t("In {hours} hours a week there’s room for about {fit, plural, one{# precise application} other{# precise applications}}. The plan asks for five, so find two more hours or expect a longer search.", { hours: n.hours, fit }));
  return out.slice(0, 4);
}
