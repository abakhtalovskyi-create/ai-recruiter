import { randomUUID } from "node:crypto";
import { type CvExtraction, type Fact, type ProofProfile, type Skill, extractSkills, skillName, translator } from "@air/core";
import type { Sql } from "./client.js";

/** Names are kept in English and translated where they are shown. */
const en = translator("en");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Make sure a profile row exists for a signed-in user (auth.users row created at registration). */
export async function ensureProfile(sql: Sql, userId: string, displayName?: string): Promise<void> {
  await sql`insert into profiles (user_id, display_name) values (${userId}, ${displayName ?? null})
    on conflict (user_id) do nothing`;
}

/**
 * Writes the whole profile: preferences, facts and skills. Facts and skills are
 * replaced, so the profile in the database is exactly what the user last confirmed.
 * Fact ids from the extractor ("f1") become uuids; skill proofs follow them.
 */
export async function saveProfile(sql: Sql, p: ProofProfile, opts: { cvUploadId?: string } = {}): Promise<ProofProfile> {
  const idMap = new Map<string, string>();
  for (const f of p.facts) idMap.set(f.id, UUID.test(f.id) ? f.id : randomUUID());
  const facts: Fact[] = p.facts.map((f) => ({ ...f, id: idMap.get(f.id)! }));
  const skills: Skill[] = p.skills.map((s) => ({ ...s, proof: s.proof.map((id) => idMap.get(id)).filter((x): x is string => !!x) }));

  await sql.begin(async (tx) => {
    await tx`
      insert into profiles (user_id, headline, target_roles, seniority, years_experience, locations, workplaces,
        work_authorization, salary_floor, salary_currency, english_level, languages, updated_at)
      values (${p.userId}, ${p.headline ?? null}, ${p.targetRoles}, ${p.seniority ?? null}, ${p.yearsExperience ?? null},
        ${p.locations}, ${p.workplaces}, ${p.workAuthorization}, ${p.salaryFloor?.amount ?? null},
        ${p.salaryFloor?.currency ?? null}, ${p.englishLevel ?? null}, ${p.languages ?? null}, now())
      on conflict (user_id) do update set
        headline = excluded.headline, target_roles = excluded.target_roles, seniority = excluded.seniority,
        years_experience = excluded.years_experience, locations = excluded.locations, workplaces = excluded.workplaces,
        work_authorization = excluded.work_authorization, salary_floor = excluded.salary_floor,
        salary_currency = excluded.salary_currency, english_level = excluded.english_level, languages = excluded.languages, updated_at = now()`;
    await tx`delete from profile_skills where user_id = ${p.userId}`;
    await tx`delete from facts where user_id = ${p.userId}`;
    for (const f of facts) {
      const quote = f.evidence.find((e) => e.type === "cv")?.ref ?? null;
      await tx`insert into facts ${tx({
        id: f.id, user_id: p.userId, kind: f.kind, text: f.text, evidence: tx.json(f.evidence as never),
        confirmed: f.confirmed, source_quote: quote, cv_upload_id: opts.cvUploadId ?? null,
      })}`;
    }
    for (const s of skills) {
      await tx`insert into profile_skills ${tx({ user_id: p.userId, skill_key: s.key, name: s.name, years: s.years ?? null, proof: s.proof })}
        on conflict (user_id, skill_key) do nothing`;
    }
  });
  return { ...p, facts, skills };
}

export async function loadProfile(sql: Sql, userId: string): Promise<ProofProfile | undefined> {
  const [r] = await sql`select * from profiles where user_id = ${userId}`;
  if (!r) return undefined;
  const facts = await sql`select id, kind, text, evidence, confirmed from facts where user_id = ${userId} order by created_at, id`;
  const skills = await sql`select skill_key, name, years, proof from profile_skills where user_id = ${userId} order by skill_key`;
  return {
    userId,
    headline: r.headline ?? undefined,
    targetRoles: r.target_roles,
    seniority: r.seniority ?? undefined,
    yearsExperience: r.years_experience != null ? Number(r.years_experience) : undefined,
    englishLevel: r.english_level ?? undefined,
    languages: r.languages ?? undefined,
    locations: r.locations,
    workplaces: r.workplaces,
    workAuthorization: r.work_authorization,
    salaryFloor: r.salary_floor != null ? { amount: r.salary_floor, currency: r.salary_currency ?? "USD" } : undefined,
    facts: facts.map((f) => ({ id: f.id, kind: f.kind, text: f.text, evidence: f.evidence, confirmed: f.confirmed })),
    skills: skills.map((s) => ({ key: s.skill_key, name: s.name, years: s.years != null ? Number(s.years) : undefined, proof: s.proof })),
  };
}

export type SearchPrefs = Pick<ProofProfile, "targetRoles" | "seniority" | "englishLevel" | "languages" | "workplaces" | "workAuthorization" | "locations" | "salaryFloor">;

/** What the person is looking for. Facts and skills stay untouched. */
export async function savePreferences(sql: Sql, userId: string, p: SearchPrefs): Promise<void> {
  await sql`update profiles set target_roles = ${p.targetRoles}, seniority = ${p.seniority ?? null}, english_level = ${p.englishLevel ?? null}, languages = ${p.languages ?? null},
    workplaces = ${p.workplaces}, work_authorization = ${p.workAuthorization}, locations = ${p.locations},
    salary_floor = ${p.salaryFloor?.amount ?? null}, salary_currency = ${p.salaryFloor?.currency ?? null}, updated_at = now()
    where user_id = ${userId}`;
}

/** Marks the facts the user ticked as true; the rest stay unconfirmed and never reach an application. */
export async function confirmFacts(sql: Sql, userId: string, confirmedIds: string[]): Promise<number> {
  const ids = confirmedIds.filter((id) => UUID.test(id));
  await sql`update facts set confirmed = false where user_id = ${userId}`;
  if (!ids.length) return 0;
  const r = await sql`update facts set confirmed = true where user_id = ${userId} and id = any(${ids}::uuid[])`;
  return r.count;
}

/** One block of facts at a time, without touching the others. */
export async function setConfirmed(sql: Sql, userId: string, factIds: string[], on: boolean): Promise<number> {
  const ids = factIds.filter((id) => UUID.test(id));
  if (!ids.length) return 0;
  const n = (await sql`update facts set confirmed = ${on} where user_id = ${userId} and id = any(${ids}::uuid[])`).count;
  // The moment the product starts working for a person; the admin panel counts it.
  if (on && n) await sql`insert into events (user_id, name) select ${userId}, 'facts_confirmed' where not exists (select 1 from events where user_id = ${userId} and name = 'facts_confirmed')`;
  return n;
}

/** Skills named in the person's own words now have this fact as proof. */
async function proveSkills(sql: Sql, userId: string, factId: string, text: string): Promise<void> {
  const keys = extractSkills(text);
  await sql`update profile_skills set proof = array_remove(proof, ${factId}::uuid) where user_id = ${userId} and not (skill_key = any(${keys}))`;
  for (const k of keys) await sql`insert into profile_skills (user_id, skill_key, name, proof) values (${userId}, ${k}, ${skillName(en, k)}, array[${factId}::uuid])
    on conflict (user_id, skill_key) do update set proof = case when ${factId}::uuid = any(profile_skills.proof) then profile_skills.proof else profile_skills.proof || ${factId}::uuid end`;
}
const answer = (text: string) => [{ type: "user_answer", ref: text }];

/** The person corrected a fact. Their word is the evidence now, and it counts as confirmed. */
export async function editFact(sql: Sql, userId: string, id: string, text: string): Promise<boolean> {
  const t = text.trim().replace(/\s+/g, " ").slice(0, 600);
  if (!UUID.test(id) || t.length < 5) return false;
  const r = await sql`update facts set text = ${t}, confirmed = true, evidence = evidence || ${sql.json(answer(t) as never)} where id = ${id} and user_id = ${userId}`;
  if (r.count) await proveSkills(sql, userId, id, t);
  return r.count === 1;
}

const FACTS_MAX = 120;
/** Something true that the CV does not say. */
export async function addFact(sql: Sql, userId: string, kind: Fact["kind"], text: string): Promise<string | undefined> {
  const t = text.trim().replace(/\s+/g, " ").slice(0, 600);
  if (t.length < 5 || !["role", "achievement", "project", "education", "certification"].includes(kind)) return undefined;
  const id = randomUUID();
  const r = await sql`insert into facts (id, user_id, kind, text, evidence, confirmed) select ${id}, ${userId}, ${kind}, ${t}, ${sql.json(answer(t) as never)}, true
    where (select count(*) from facts where user_id = ${userId}) < ${FACTS_MAX}`;
  if (!r.count) return undefined;
  await proveSkills(sql, userId, id, t);
  return id;
}

export async function removeFact(sql: Sql, userId: string, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  await sql`update profile_skills set proof = array_remove(proof, ${id}::uuid) where user_id = ${userId}`;
  return (await sql`delete from facts where id = ${id} and user_id = ${userId}`).count === 1;
}

export async function createCvUpload(sql: Sql, u: { userId: string; fileName: string; mime: string; storagePath: string; text?: string }): Promise<string> {
  const [r] = await sql<{ id: string }[]>`insert into cv_uploads ${sql({
    user_id: u.userId, file_name: u.fileName, mime: u.mime, storage_path: u.storagePath,
    text: u.text ?? null, status: u.text ? "parsed" : "uploaded",
  })} returning id`;
  return r!.id;
}

export async function setCvExtraction(sql: Sql, id: string, x: CvExtraction | { error: string }): Promise<void> {
  if ("error" in x) await sql`update cv_uploads set status = 'failed', error = ${x.error} where id = ${id}`;
  else await sql`update cv_uploads set status = 'extracted', extraction = ${sql.json(x as never)}, error = null where id = ${id}`;
}

/** Deletes everything we hold about the user (profile cascades to facts, matches, uploads...). */
export async function deleteUserData(sql: Sql, userId: string): Promise<string[]> {
  const paths = (await sql<{ storage_path: string }[]>`select storage_path from cv_uploads where user_id = ${userId}`).map((r) => r.storage_path);
  await sql`delete from events where user_id = ${userId}`;
  await sql`delete from profiles where user_id = ${userId}`;
  return paths; // caller removes these objects from storage
}

/** Everything we hold about one person, as JSON (GDPR / Ukrainian data-protection access right). */
export async function exportUserData(sql: Sql, userId: string): Promise<Record<string, unknown>> {
  const q = (t: string) => sql.unsafe(`select * from ${t} where user_id = $1`, [userId]);
  const [profile] = await q("profiles");
  const apps = await q("applications");
  const ids = apps.map((a) => a.id as string);
  return {
    exported_at: new Date().toISOString(),
    profile: profile ? { ...profile, embedding: undefined } : null,
    facts: await q("facts"),
    skills: await q("profile_skills"),
    cv_uploads: await q("cv_uploads"),
    matches: await q("matches"),
    drafts: await q("drafts"),
    applications: apps,
    application_events: ids.length ? await sql`select * from application_events where application_id = any(${ids}::uuid[])` : [],
    account: (await sql`select email, locale, tz, country, created_at, last_seen_at from auth.users where id = ${userId}`)[0] ?? null,
    coach_weeks: await q("coach_weeks"),
    journeys: await q("journeys"),
    acquaintances: await q("acquaintances"),
    analyses: await q("analyses"),
    journey_weeks: await sql`select w.* from journey_weeks w join journeys j on j.id = w.journey_id where j.user_id = ${userId} order by w.starts_at`,
    consents: await q("consents"),
    orders: await q("orders"),
    subscriptions: await q("subscriptions"),
    refund_requests: await sql`select r.* from refund_requests r join orders o on o.id = r.order_id where o.user_id = ${userId}`,
    mails: await sql`select kind, subject, created_at, sent_at from mails where user_id = ${userId}`,
  };
}
