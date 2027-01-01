/**
 * One site, many languages. English is the source: the code says t("Open jobs"), and a
 * language is one file that maps English to its own words. What a file lacks is shown in
 * English, and a test lists it. A new language = a new file here, a line in LOCALES below and
 * in CATALOGUES (index.ts), and components/speak-xx.tsx (plus a line in speak.tsx) in the web app.
 *
 * Messages are a small part of ICU: {name}, and {n, plural, one{# job} other{# jobs}}.
 */
export type Messages = Record<string, string>;
/** name: what its speakers call it; tag: for Intl, that is dates, numbers, plurals and country names. */
export const LOCALES = {
  en: { name: "English", tag: "en-GB" },
  uk: { name: "Українська", tag: "uk-UA" },
} as const;
export type Locale = keyof typeof LOCALES;
export const DEFAULT_LOCALE: Locale = "en";
export const isLocale = (s: unknown): s is Locale => typeof s === "string" && Object.hasOwn(LOCALES, s);
export const toLocale = (s: unknown): Locale => (isLocale(s) ? s : DEFAULT_LOCALE);

/** Marks a text that is translated later, with t(), for lists that live outside functions. */
export const msg = (s: string): string => s;

/** null and false are an optional part of the sentence that is not there this time. */
export type Args = Record<string, string | number | null | false>;
export interface T { (message: string, args?: Args): string; readonly locale: Locale; readonly tag: string }

type Node = string | { arg: string } | { arg: string; forms: Record<string, Node[]> };
const PARSED = new Map<string, Node[]>();

/** Reads a message once; a quoted '{' is a plain brace. */
function parse(s: string): Node[] {
  let i = 0;
  const read = (inPlural: boolean): Node[] => {
    const out: Node[] = [];
    let text = "";
    const flush = () => { if (text) out.push(text); text = ""; };
    while (i < s.length && s[i] !== "}") {
      const c = s[i]!;
      if (c === "'" && (s[i + 1] === "{" || s[i + 1] === "}") && s[i + 2] === "'") { text += s[i + 1]; i += 3; continue; }
      if (c === "#" && inPlural) { flush(); out.push({ arg: "#" }); i++; continue; }
      if (c !== "{") { text += c; i++; continue; }
      flush();
      const m = /^\{\s*(\w+)\s*(\}|,\s*plural\s*,)/.exec(s.slice(i));
      if (!m) throw new Error(`Bad message: ${s}`);
      i += m[0].length;
      if (m[2] === "}") { out.push({ arg: m[1]! }); continue; }
      const forms: Record<string, Node[]> = {};
      for (;;) {
        const f = /^\s*(=?\w+)\s*\{/.exec(s.slice(i));
        if (!f) break;
        i += f[0].length; forms[f[1]!] = read(true); i++;
      }
      i = s.indexOf("}", i) + 1;
      out.push({ arg: m[1]!, forms });
    }
    flush();
    return out;
  };
  return read(false);
}

const RULES = new Map<string, Intl.PluralRules>(), NUMBERS = new Map<string, Intl.NumberFormat>();
const rules = (tag: string) => RULES.get(tag) ?? RULES.set(tag, new Intl.PluralRules(tag)).get(tag)!;
const number = (tag: string, n: number) => (NUMBERS.get(tag) ?? NUMBERS.set(tag, new Intl.NumberFormat(tag)).get(tag)!).format(n);

function render(nodes: Node[], args: Args, tag: string, hash?: number): string {
  let out = "";
  for (const n of nodes) {
    if (typeof n === "string") out += n;
    else if (n.arg === "#") out += number(tag, hash!);
    else if ("forms" in n) {
      const v = Number(args[n.arg]);
      out += render(n.forms[`=${v}`] ?? n.forms[rules(tag).select(v)] ?? n.forms.other ?? n.forms.many ?? [], args, tag, v);
    } else { const v = args[n.arg]; out += v === undefined ? `{${n.arg}}` : v === null || v === false ? "" : typeof v === "number" ? number(tag, v) : v; }
  }
  return out;
}

/** Fills in a message that is already in the right language. */
export function format(message: string, args: Args, tag: string): string {
  if (!message.includes("{")) return message;
  let p = PARSED.get(message);
  if (!p) PARSED.set(message, (p = parse(message)));
  return render(p, args, tag);
}

/** "Log in##title" and "Log in" are the same in English and two words elsewhere. */
const CONTEXT = /##\w+$/;

/** In the US and Canada a CV is a resume, and some words lose a letter. The date turns round too: "January 2". */
const US: [RegExp, string][] = [[/(^|[.!?]\s+|\n)CV(s?)\b/g, "$1Resume$2"], [/\bCV(s?)\b/g, "resume$1"], [/\b(optimi|recogni|organi)s(e|ed|es|ing|ation)\b/gi, "$1z$2"], [/\bcancell(ed|ing)\b/gi, "cancel$1"], [/\blabour\b/gi, "labor"]];
const AMERICAN = new Map<string, string>();
const american = (s: string) => AMERICAN.get(s) ?? AMERICAN.set(s, US.reduce((x, [re, to]) => x.replace(re, to), s)).get(s)!;
export const speaksAmerican = (locale: Locale, country?: string | null): boolean => locale === "en" && (country === "US" || country === "CA");

/** t() from a catalogue; the browser gets only its own language this way. */
export function makeT(locale: Locale, messages: Messages, country?: string | null): T {
  const us = speaksAmerican(locale, country), tag = us ? "en-US" : LOCALES[locale].tag;
  return Object.assign((m: string, args: Args = {}) => { const s = messages[m] ?? m.replace(CONTEXT, ""); return format(us ? american(s) : s, args, tag); }, { locale, tag });
}

/** The best language we have for an Accept-Language header, or undefined when none fits. */
export function pickLocale(header: string | null | undefined): Locale | undefined {
  const wanted = (header ?? "").split(",").map((p) => { const [tag = "", q] = p.trim().split(";q="); return { lang: tag.toLowerCase().split("-")[0]!, q: q ? Number(q) : 1 }; });
  return wanted.sort((a, b) => b.q - a.q).map((w) => w.lang).find(isLocale);
}
