import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { COUNTRIES, LOCALES, type Locale, isLocale, pickLocale, toLocale, translator } from "@air/core";
import { toZone } from "@air/db";
import { currentUser } from "./auth";
import { countryOfZone } from "./zones";
import { type W, makeW } from "./t";

/** Choices the browser remembers; the same names in proxy.ts and components/ways.tsx. */
export const LANG = "air_lang", ZONE = "air_tz", PLACE = "air_country";

export interface Here { locale: Locale; tz: string; /** Where the reader works from, as they said or as we guess. */ country: string | null; /** They chose the country themselves. */ sure: boolean }

/**
 * Who is reading. On public pages the address decides the language ("/uk/how"), in the cabinet
 * the person's own choice does. The clock and the country come from the account, then from what
 * the browser told us, then from the order of languages it prefers; nobody is ever redirected by a guess.
 */
export const here = cache(async (): Promise<Here> => {
  const [h, c, u] = await Promise.all([headers(), cookies(), currentUser()]);
  const get = (k: string) => c.get(k)?.value, asked = h.get("accept-language");
  const byAddress = h.get("x-locale"), saved = get(LANG);
  const locale = isLocale(byAddress) ? byAddress : u?.locale ?? (isLocale(saved) ? saved : undefined) ?? pickLocale(asked) ?? toLocale(null);
  const tz = toZone(u?.tz ?? decodeURIComponent(get(ZONE) ?? ""));
  const own = u?.country ?? get(PLACE), known = own && COUNTRIES.includes(own) ? own : null;
  const region = /-([A-Z]{2})\b/.exec(asked ?? "")?.[1], guess = [h.get("cf-ipcountry"), countryOfZone(tz), region].find((x) => x && COUNTRIES.includes(x)) ?? null;
  return { locale, tz, country: known ?? guess, sure: !!known };
});

export const getT = cache(async (): Promise<W> => { const r = await here(); return makeW(translator(r.locale, r.country), r.tz); });

/** The same page in every language, for search engines. English lives without a prefix and is the default. */
export const everyLanguage = (path: string) => ({ "x-default": path, ...Object.fromEntries((Object.keys(LOCALES) as Locale[]).map((l) => [l, makeW(translator(l), "UTC").to(path)])) });
export async function pageMeta(title: string, path: string): Promise<Metadata> {
  const t = await getT();
  return { title: t(title), alternates: { canonical: t.to(path), languages: everyLanguage(path) } };
}
