import { type Locale, type Messages, type T, makeT, speaksAmerican } from "./t.js";
import { uk } from "./uk.js";

export * from "./t.js";

/** Every language with its words. Only for the server: the browser gets one language at a time. */
export const CATALOGUES: Record<Locale, Messages> = { en: {}, uk };
const READY = new Map<string, T>();
/** The country matters only for English: "resume" in the US, "CV" elsewhere. */
export function translator(locale: Locale, country?: string | null): T {
  const key = speaksAmerican(locale, country) ? "en-US" : locale;
  return READY.get(key) ?? READY.set(key, makeT(locale, CATALOGUES[locale], country)).get(key)!;
}
