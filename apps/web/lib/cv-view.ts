import "server-only";
import { COUNTRIES, CURRENCIES, SPEECHES, type ProofProfile, type T, countryName, currencyOf, doubt, languageName, likelySpeeches, postingLanguage, quickRead } from "@air/core";
import type { FactRow } from "@/components/cv";
import type { PrefLists, PrefValues } from "@/components/prefs";
import { sql } from "./db";

export interface LastCv { status: string; text: string; at: Date }
/** The newest upload, and separately the one the current facts were read from. */
export async function lastCv(userId: string): Promise<LastCv | undefined> {
  const [r] = await sql<{ status: string; text: string | null; created_at: Date }[]>`select status, text, created_at from cv_uploads where user_id = ${userId} order by created_at desc limit 1`;
  return r && { status: r.status, text: r.text ?? "", at: r.created_at };
}
export async function readCvText(userId: string): Promise<string> {
  const [r] = await sql<{ text: string | null }[]>`select text from cv_uploads where user_id = ${userId} and status in ('extracted','confirmed') order by created_at desc limit 1`;
  return r?.text ?? "";
}

export async function factRows(p: ProofProfile, text: string): Promise<FactRow[]> {
  const quotes = new Map((await sql<{ id: string; source_quote: string | null }[]>`select id, source_quote from facts where user_id = ${p.userId}`).map((r) => [r.id, r.source_quote]));
  return p.facts.map((f) => ({ id: f.id, kind: f.kind, text: f.text, confirmed: f.confirmed, quote: quotes.get(f.id) ?? null, own: f.evidence.some((e) => e.type === "user_answer"), doubt: text ? doubt(f, text) : null }));
}

/** People of these countries name their pay by the year. */
const YEARLY = new Set(["US", "GB", "CA", "AU", "NZ", "IE", "IN", "SG", "JP", "DE", "FR", "NL", "BE", "AT", "CH", "DK"]);

/** The form as the person left it, or a first guess from the CV text and from where they live. */
export function prefValues(p: ProofProfile, text: string, country: string | null, locale?: string): PrefValues {
  const set = p.targetRoles.length > 0, q = set ? null : quickRead(text), yearly = YEARLY.has(country ?? "");
  return {
    roles: set ? p.targetRoles : q!.roles, seniority: p.seniority ?? q?.seniority ?? "", english: p.englishLevel ?? q?.english ?? "", speeches: p.languages ?? likelySpeeches(p.workAuthorization.length ? p.workAuthorization : country ? [country] : [], [locale, postingLanguage(text)]), city: p.locations.join(", "),
    salary: p.salaryFloor ? Math.round(p.salaryFloor.amount / (yearly ? 1 : 12)) : null, currency: p.salaryFloor?.currency ?? currencyOf(country ?? undefined), yearly,
    workplaces: p.workplaces.length ? p.workplaces : ["remote", "hybrid"], auth: p.workAuthorization.length ? p.workAuthorization : country ? [country] : [],
  };
}

/** Every country in the reader's language, in their alphabet's order. */
export function countryList(t: T): [string, string][] {
  const by = new Intl.Collator(t.tag);
  return COUNTRIES.map((c): [string, string] => [c, countryName(c, t.tag)]).sort((a, b) => by.compare(a[1], b[1]));
}
export const prefLists = (t: T): PrefLists => ({ countries: countryList(t), currencies: [...CURRENCIES], speeches: Object.fromEntries(SPEECHES.map((l): [string, string] => [l, languageName(l, t.tag)]).sort((a, b) => a[1].localeCompare(b[1], t.tag))) });
