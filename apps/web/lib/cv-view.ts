import "server-only";
import { type ProofProfile, doubt, quickRead } from "@air/core";
import type { FactRow } from "@/components/cv";
import type { PrefValues } from "@/components/prefs";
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

/** The form as the person left it, or a first guess from the CV text. */
export function prefValues(p: ProofProfile, text = ""): PrefValues {
  const set = p.targetRoles.length > 0, q = set ? null : quickRead(text);
  return {
    roles: set ? p.targetRoles : q!.roles, seniority: p.seniority ?? q?.seniority ?? "", english: p.englishLevel ?? q?.english ?? "", city: p.locations.join(", "),
    salary: p.salaryFloor ? Math.round(p.salaryFloor.amount / 12) : null, workplaces: p.workplaces.length ? p.workplaces : ["remote", "hybrid"], auth: p.workAuthorization.length ? p.workAuthorization : ["UA"],
  };
}
