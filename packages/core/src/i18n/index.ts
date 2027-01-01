import { type Locale, type Messages, type T, makeT } from "./t.js";
import { uk } from "./uk.js";

export * from "./t.js";

/** Every language with its words. Only for the server: the browser gets one language at a time. */
export const CATALOGUES: Record<Locale, Messages> = { en: {}, uk };
const READY = new Map<Locale, T>();
export const translator = (locale: Locale): T => READY.get(locale) ?? READY.set(locale, makeT(locale, CATALOGUES[locale])).get(locale)!;
