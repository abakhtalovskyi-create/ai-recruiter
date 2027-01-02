import type { Job } from "@air/core";
import { type T, msg } from "@air/core/src/i18n/t";
import { money } from "@air/core/src/prices";
import type { W } from "./t";

type When = Date | string | null | undefined;
const show = (t: W, d: Date | string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(t.tag, { timeZone: t.tz, ...o }).format(new Date(d)).replace(/\s*р\.?$/, "");
export const day = (t: W, d: When) => (d ? show(t, d, { day: "numeric", month: "long" }) : t("none"));
export const fullDay = (t: W, d: When) => (d ? show(t, d, { day: "numeric", month: "short", year: "numeric" }) : t("none"));
export const dayTime = (t: W, d: When) => (d ? show(t, d, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : t("not yet"));
/** 31 January 2027 */
export const longDay = (t: W, d: Date | string) => show(t, d, { day: "numeric", month: "long", year: "numeric" });
export const num = (t: T, n: number) => new Intl.NumberFormat(t.tag).format(n);

export function ago(t: T, d: When, now = Date.now()): string {
  if (!d) return t("never");
  const m = Math.max(0, Math.floor((now - new Date(d).getTime()) / 60_000));
  if (m < 1) return t("just now");
  if (m < 60) return t("{m} min ago", { m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("{h} h ago", { h });
  const n = Math.floor(h / 24);
  return t("{n, plural, one{# day} other{# days}} ago", { n });
}

export const APP_STATUS: Record<string, string> = {
  submitted: msg("Sent"), viewed: msg("Viewed"), screen: msg("Screening"), interview: msg("Interview"), final: msg("Final"),
  offer: msg("Offer"), rejected: msg("Rejected"), ghosted: msg("No answer"), withdrawn: msg("Withdrawn"),
};
export const CV_STATUS: Record<string, string> = {
  uploaded: msg("uploaded"), parsed: msg("waiting to be read"), processing: msg("being read"), extracted: msg("read"), confirmed: msg("confirmed"), failed: msg("could not be read"),
};
export const SENIORITY: Record<string, string> = {
  intern: "Intern", junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead", staff: "Staff", manager: msg("Manager"), principal: "Principal", director: msg("Director"),
};
export const SOURCE: Record<string, string> = { djinni: "Djinni", dou: "DOU", jooble: "Jooble", greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", recruitee: "Recruitee", teamtailor: "Teamtailor", workable: "Workable", himalayas: "Himalayas", remoteok: "Remote OK", jobicy: "Jobicy", remotive: "Remotive", arbeitnow: "Arbeitnow", boards: msg("Company pages") };
export const RESPONSE: Record<string, string> = { "Very high": msg("very actively"), High: msg("actively"), Medium: msg("moderately"), Low: msg("rarely") };
export const WORKPLACE: Record<string, string> = { remote: msg("Remote"), hybrid: msg("Hybrid"), onsite: msg("Office"), unknown: msg("Way of working not stated") };
export const ORDER_STATUS: Record<string, string> = { created: msg("not finished"), approved: msg("paid"), declined: msg("declined"), refunded: msg("returned"), expired: msg("expired") };

/** Pay as the board itself names it: a month on Djinni, a year everywhere else, in the currency of the posting. */
export function salary(t: T, j: Pick<Job, "salary" | "source">): string | null {
  const s = j.salary, monthly = j.source === "djinni";
  if (!s || (!s.min && !s.max)) return null;
  const f = (v: number) => money(monthly ? Math.round(v / 12) : Math.round(v), s.currency ?? "USD", t.tag);
  const sum = s.min && s.max && s.min !== s.max ? `${f(s.min)}–${f(s.max)}` : s.min ? t("from {min}", { min: f(s.min) }) : t("up to {max}", { max: f(s.max!) });
  return s.min && s.min === s.max ? f(s.min) + per(t, monthly) : sum + per(t, monthly);
}
/** The same for a line in a list, where a long sum would squeeze the title: "£120K – £168K a year". */
export function salaryShort(t: T, j: Pick<Job, "salary" | "source">): string | null {
  const s = j.salary, monthly = j.source === "djinni";
  if (!s?.min || !s.max || s.min === s.max) return salary(t, j);
  try {
    // TypeScript’s library for this target does not know formatRange yet; Node and browsers do.
    const f = new Intl.NumberFormat(t.tag, { style: "currency", currency: s.currency ?? "USD", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0, ...(!monthly && { notation: "compact" as const }) }) as Intl.NumberFormat & { formatRange(a: number, b: number): string };
    return f.formatRange(Math.round(s.min / (monthly ? 12 : 1)), Math.round(s.max / (monthly ? 12 : 1))) + per(t, monthly);
  } catch { return salary(t, j); }
}
const per = (t: T, monthly: boolean) => (monthly ? t(" a month") : t(" a year"));
/** The day the terms and the privacy page last changed. */
export const EDITION = msg("2 January 2027");
