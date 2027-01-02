import { type T, msg } from "../i18n/t.js";

/** People the person already knows, and how to ask them for a word. Nothing here ever goes to a model. */
export const KNOWN_FROM = { worked: msg("We worked together"), studied: msg("We studied together"), friend: msg("A friend"), met: msg("We’ve met once or twice") } as const;
export type KnownFrom = keyof typeof KNOWN_FROM;
export const isKnownFrom = (s: unknown): s is KnownFrom => typeof s === "string" && Object.hasOwn(KNOWN_FROM, s);

const LEGAL = new Set(["inc", "llc", "ltd", "limited", "gmbh", "corp", "corporation", "co", "plc", "bv", "sa", "ag", "oy", "ab", "тов", "фоп", "llp", "sro"]);
/** "Grammarly, Inc." and "grammarly" are one company. */
export function companyKey(name: string): string {
  const words = name.normalize("NFKC").toLowerCase().replace(/[’'ʼ"«»“”]/g, "").replace(/\b([a-z])\.(?=[a-z]\b)/g, "$1").replace(/\.(?=\p{L}{2,3}\b)/gu, " ").split(/[^\p{L}\p{N}+&]+/u).filter(Boolean);
  while (words.length > 1 && LEGAL.has(words.at(-1)!)) words.pop();
  while (words.length > 1 && /^(тов|фоп|пп|ат)$/.test(words[0]!)) words.shift();
  return words.join(" ");
}

export interface Ask { name: string; from: KnownFrom; company: string; /** The job it is about; without one we only ask who to talk to. */ job?: { title: string; url: string } }
/** Short, easy to refuse, and about one thing. Nothing about the person is claimed here. */
export function askText(t: T, a: Ask): string {
  const hello = a.from === "met" ? t("Hello, {name}! We’ve met before, I hope you remember me.", { name: a.name }) : t("Hi, {name}!", { name: a.name });
  return a.job
    ? `${hello} ${t("I’m looking for a job and saw that {company} has an opening: {title}. It’s close to what I do. Could you pass my CV to whoever is hiring, or tell me who to write to?", { company: a.company, title: a.job.title })}\n${a.job.url}\n${t("If it’s awkward, just say so, that’s fine.")}`
    : `${hello} ${t("I’m looking for a job and remembered that you’re at {company}. Is anyone there hiring people like me now, or soon? I’d be glad to know who to talk to.", { company: a.company })}\n${t("If it’s awkward, just say so, that’s fine.")}`;
}
