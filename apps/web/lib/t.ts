import { type T, DEFAULT_LOCALE } from "@air/core/src/i18n/t";

/** What a page needs to speak to one reader: their words, their clock, and links in their language. */
export interface W extends T { readonly tz: string; /** "/how" becomes "/uk/how" for a reader of Ukrainian. Only for public pages: the cabinet has one address. */ to(path: string): string }

export function makeW(t: T, tz: string): W {
  const pre = t.locale === DEFAULT_LOCALE ? "" : `/${t.locale}`;
  return Object.assign(((m, a) => t(m, a)) as T, { locale: t.locale, tag: t.tag, tz, to: (p: string) => (pre ? pre + p.replace(/^\/(?=$|[?#])/, "") : p) });
}
