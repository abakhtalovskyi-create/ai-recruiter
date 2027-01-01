/** The language a posting is written in, told by its most common little words. Undefined when it is too short or mixed. */
const WORDS: Record<string, string> = {
  en: "the and you with our for will are", de: "und die der wir mit für das dich ist bei", fr: "les des nous vous et dans pour une avec est", es: "los las con para una del que nuestro el y", pt: "com para uma os você dos não nossa em e",
  it: "di che per con una sono nostro della il e", nl: "het een van voor met je wij zijn onze", pl: "w i na się do oraz dla jest", cs: "se na pro nebo jsme že si je", uk: "та що для ми ти від на і", sv: "och att för som med vi är du",
};
const SETS = Object.entries(WORDS).map(([k, w]) => [k, new Set(w.split(" "))] as const);
export function postingLanguage(text: string): string | undefined {
  const head = text.slice(0, 3000);
  if ((head.match(/[\uac00-\ud7af]/g)?.length ?? 0) > 60) return "ko";
  if ((head.match(/[\u3040-\u30ff]/g)?.length ?? 0) > 60) return "ja";
  const words = head.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length < 40) return undefined;
  const n = SETS.map(([k, s]) => [k, words.filter((w) => s.has(w)).length / s.size] as const).sort((a, b) => b[1] - a[1]);
  return n[0]![1] * n.length > 0 && n[0]![1] > n[1]![1] * 1.5 ? n[0]![0] : undefined;
}
/** Where a language is spoken at work, so that a German posting is no surprise to somebody in Austria. */
const SPOKEN: Record<string, string> = {
  de: "DE AT CH LI LU", fr: "FR BE CH LU CA MC SN CI MA TN", es: "ES MX AR CO CL PE UY VE EC BO PY CR PA GT HN SV NI DO PR", pt: "PT BR AO MZ", it: "IT CH", nl: "NL BE", pl: "PL", cs: "CZ SK", uk: "UA", sv: "SE", da: "DK", no: "NO", fi: "FI", ko: "KR", ja: "JP", zh: "CN TW HK SG", he: "IL", ar: "AE SA EG QA KW BH OM JO LB MA TN DZ IQ", tr: "TR",
};
export const spokenIn = (lang: string, countries: readonly string[]): boolean => lang === "en" || countries.some((c) => SPOKEN[lang]?.split(" ").includes(c));
/** Languages other than English that postings come in. */
export const SPEECHES: readonly string[] = Object.keys(SPOKEN);
/** What the person most likely speaks, before they say it themselves. */
export const likelySpeeches = (countries: readonly string[], also: readonly (string | undefined)[] = []): string[] => SPEECHES.filter((l) => also.includes(l) || spokenIn(l, countries));

const NAMES: Record<string, string> = { german: "de", deutsch: "de", french: "fr", spanish: "es", portuguese: "pt", italian: "it", dutch: "nl", flemish: "nl", polish: "pl", czech: "cs", ukrainian: "uk", swedish: "sv", korean: "ko", japanese: "ja", mandarin: "zh", chinese: "zh", hebrew: "he", arabic: "ar", turkish: "tr", danish: "da", norwegian: "no", finnish: "fi" };
const NAME = Object.keys(NAMES).join("|"), ASKS = new RegExp(`\\b(${NAME})(?:[ -](?:speak(?:ing|er)s?|native|fluent)\\b| \\(?[BC][12]\\b)|\\b(?:fluent|native|speaks?|with)(?: in)? (${NAME})\\b(?! (?:market|client|customer|team))|\\((${NAME})\\)`, "i");
/** "Account Executive, German Speaker" is written in English and still needs German. */
export const languageAsked = (title: string): string | undefined => NAMES[title.match(ASKS)?.slice(1).find(Boolean)?.toLowerCase() ?? ""];
