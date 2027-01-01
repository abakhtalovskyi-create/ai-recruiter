import type { T } from "./i18n/t.js";

const ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;|&#39;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
}

/** HTML (possibly entity-escaped, as Greenhouse sends it) to plain text. */
export function htmlToText(html: string): string {
  let s = html;
  // Greenhouse escapes the HTML itself, so decode once before stripping tags.
  if (/&lt;\w/.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|ul|ol|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(s)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function normalise(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
}

/** 4.3 -> "4.3 years", in the reader's language. */
export const yearsText = (t: T, n: number): string => t("{n, plural, one{# year} other{# years}}", { n: Math.round(n * 10) / 10 });

const WORDS: Record<string, RegExp> = {
  de: /\b(und|der|die|das|mit|für|wir|ist|sie|eine)\b/gi, fr: /\b(et|les|des|vous|nous|avec|pour|une|est|dans)\b/gi, es: /\b(y|los|las|con|para|una|del|que|nuestro|en)\b/gi,
  pt: /\b(e|os|com|para|uma|você|nosso|em|não|dos)\b/gi, pl: /\b(i|oraz|się|dla|jest|nie|na|praca|w|z)\b/gi, it: /\b(e|di|con|per|una|il|che|nostro|sono|della)\b/gi, nl: /\b(en|het|een|van|voor|met|wij|je|zijn|bij)\b/gi, en: /\b(and|the|with|for|you|we|are|our|of|to)\b/gi,
};
/** The language a text is written in, as a two-letter code: letters first, then the commonest little words. */
export function languageOf(text: string): string {
  const s = text.slice(0, 4000), cyr = s.match(/[а-яіїєґ]/gi)?.length ?? 0, lat = s.match(/[a-z]/gi)?.length ?? 0;
  if (cyr * 2 > lat) return /[іїєґ]/i.test(s) || !/[ыэёъ]/i.test(s) ? "uk" : "ru";
  const [best] = Object.entries(WORDS).map(([l, re]) => [l, s.match(re)?.length ?? 0] as const).sort((a, b) => b[1] - a[1]);
  return best && best[1] > 2 ? best[0] : "en";
}
