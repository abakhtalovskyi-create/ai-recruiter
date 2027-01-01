import { type Locale, type T, isCountry, isLocale, toLocale, translator } from "@air/core";
import type { Sql } from "./client.js";

/** How to talk to a person: their language, clock and country. Empty until known. */
export interface Ways { locale: Locale | null; tz: string | null; country: string | null }

const ZONES = new Set(Intl.supportedValuesOf("timeZone"));
/** Node and browsers disagree on a few names ("Europe/Kiev"), so any name Intl understands is fine. */
export const isZone = (s: unknown): s is string => {
  if (typeof s !== "string" || s.length > 60) return false;
  if (ZONES.has(s)) return true;
  try { new Intl.DateTimeFormat("en", { timeZone: s }); return /^[A-Z][\w+-]*(\/[\w+-]+)*$/i.test(s); } catch { return false; }
};
export const toZone = (s: unknown): string => (isZone(s) ? s : "UTC");

export async function waysOf(sql: Sql, userId: string): Promise<Ways> {
  const [r] = await sql`select locale, tz, country from auth.users where id = ${userId}`;
  return { locale: isLocale(r?.locale) ? r.locale : null, tz: r?.tz ?? null, country: r?.country ?? null };
}
/** Only what is given and makes sense is saved; the rest stays. */
export async function saveWays(sql: Sql, userId: string, w: { locale?: unknown; tz?: unknown; country?: unknown }): Promise<void> {
  const locale = isLocale(w.locale) ? w.locale : null, tz = isZone(w.tz) ? w.tz : null, country = typeof w.country === "string" && isCountry(w.country) ? w.country : null;
  if (!locale && !tz && !country) return;
  await sql`update auth.users set locale = coalesce(${locale}, locale), tz = coalesce(${tz}, tz), country = coalesce(${country}, country) where id = ${userId}`;
}

export interface Voice { t: T; tz: string; country: string | null }
/** For letters and the bot, which speak to a person who is not on the page. */
export async function voiceOf(sql: Sql, userId: string): Promise<Voice> {
  const w = await waysOf(sql, userId);
  return { t: translator(toLocale(w.locale), w.country), tz: toZone(w.tz), country: w.country };
}

/** Hour and weekday where the person is. */
export function localTime(tz: string, now: Date): { hour: number; monday: boolean } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: toZone(tz), hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { hour: Number(p.hour), monday: p.weekday === "Mon" };
}
