import { createHmac, timingSafeEqual } from "node:crypto";
import { type Locale, type MatchResult, toLocale } from "@air/core";
import type { Sql } from "./client.js";
import { toZone } from "./people.js";

/**
 * Deep-link token for t.me/<bot>?start=<token>: the user id and a short HMAC,
 * base64url, under Telegram's 64-char start-parameter limit.
 */
export function linkToken(userId: string, secret: string): string {
  const id = Buffer.from(userId.replace(/-/g, ""), "hex");
  const mac = createHmac("sha256", secret).update(id).digest().subarray(0, 12);
  return Buffer.concat([id, mac]).toString("base64url");
}

export function readLinkToken(token: string, secret: string): string | null {
  let raw: Buffer;
  try { raw = Buffer.from(token, "base64url"); } catch { return null; }
  if (raw.length !== 28) return null;
  const id = raw.subarray(0, 16), mac = raw.subarray(16);
  const want = createHmac("sha256", secret).update(id).digest().subarray(0, 12);
  if (!timingSafeEqual(mac, want)) return null;
  const h = id.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Links a chat to a profile. A chat can belong to one profile only; relinking moves it. */
export async function linkTelegram(sql: Sql, userId: string, chatId: number): Promise<boolean> {
  return sql.begin(async (tx) => {
    await tx`update profiles set telegram_chat_id = null where telegram_chat_id = ${chatId} and user_id <> ${userId}`;
    const r = await tx`update profiles set telegram_chat_id = ${chatId} where user_id = ${userId}`;
    return r.count === 1;
  });
}

export async function unlinkTelegram(sql: Sql, chatId: number): Promise<void> {
  await sql`update profiles set telegram_chat_id = null where telegram_chat_id = ${chatId}`;
}

export async function userByChat(sql: Sql, chatId: number): Promise<string | undefined> {
  const [r] = await sql<{ user_id: string }[]>`select user_id from profiles where telegram_chat_id = ${chatId}`;
  return r?.user_id;
}

export interface Recipient { userId: string; chatId: number; locale: Locale; tz: string; country: string | null }
/** People to send a digest to: linked chat and at least one confirmed fact. */
export async function digestRecipients(sql: Sql, only?: "paid" | "free", now = new Date()): Promise<Recipient[]> {
  const rows = await sql<{ user_id: string; telegram_chat_id: string; locale: string | null; tz: string | null; country: string | null }[]>`
    select p.user_id, p.telegram_chat_id, a.locale, a.tz, a.country from profiles p join auth.users a on a.id = p.user_id
    where p.telegram_chat_id is not null
      and not exists (select 1 from auth.users u where u.id = p.user_id and u.blocked_at is not null)
      and exists (select 1 from facts f where f.user_id = p.user_id and f.confirmed)
      and ${only ? sql`${only === "paid"} = exists (select 1 from orders o where o.user_id = p.user_id and o.status = 'approved' and o.access_until > ${now})` : sql`true`}`;
  return rows.map((r) => ({ userId: r.user_id, chatId: Number(r.telegram_chat_id), locale: toLocale(r.locale), tz: toZone(r.tz), country: r.country }));
}

export async function shownJobIds(sql: Sql, userId: string): Promise<Set<string>> {
  const rows = await sql<{ job_id: string }[]>`select job_id from matches where user_id = ${userId} and shown_at is not null`;
  return new Set(rows.map((r) => r.job_id));
}

export async function recordShown(sql: Sql, userId: string, items: MatchResult[], now = new Date()): Promise<void> {
  for (const m of items) {
    await sql`insert into matches ${sql({
      user_id: userId, job_id: m.jobId, score: m.score, eligible: m.eligible,
      blockers: m.blockers.map((b) => b.kind), missing: m.missing, unproven: m.unproven, shown_at: now,
    })} on conflict (user_id, job_id) do update set shown_at = excluded.shown_at, score = excluded.score`;
  }
}

export async function setDecision(sql: Sql, userId: string, jobId: string, decision: "apply" | "skip" | "save", reason?: string): Promise<boolean> {
  const r = await sql`update matches set decision = ${decision}, skip_reason = ${reason ?? null}
    where user_id = ${userId} and job_id = ${jobId}`;
  return r.count === 1;
}

/** Same from the website, where the job may never have been in a digest. null clears the choice. */
export async function decide(sql: Sql, userId: string, m: MatchResult, decision: "skip" | "save" | null, reason?: string): Promise<void> {
  await sql`insert into matches ${sql({
    user_id: userId, job_id: m.jobId, score: m.score, eligible: m.eligible, blockers: m.blockers.map((b) => b.kind), missing: m.missing,
    unproven: m.unproven, decision, skip_reason: reason ?? null,
  })} on conflict (user_id, job_id) do update set decision = excluded.decision, skip_reason = excluded.skip_reason`;
}

export async function decisionMap(sql: Sql, userId: string): Promise<Map<string, { decision: "apply" | "skip" | "save"; reason: string | null }>> {
  const rows = await sql<{ job_id: string; decision: "apply" | "skip" | "save"; skip_reason: string | null }[]>`
    select job_id, decision, skip_reason from matches where user_id = ${userId} and decision is not null`;
  return new Map(rows.map((r) => [r.job_id, { decision: r.decision, reason: r.skip_reason }]));
}

/** Past decisions with the job's title and company, for learning preferences. */
export async function decisionsFor(sql: Sql, userId: string): Promise<import("@air/core").Decision[]> {
  const rows = await sql<{ company: string; title: string; workplace: string; decision: "apply" | "skip" | "save"; skip_reason: string | null }[]>`
    select j.company, j.title, j.workplace, m.decision, m.skip_reason from matches m join jobs j on j.id = m.job_id
    where m.user_id = ${userId} and m.decision is not null`;
  return rows.map((r) => ({ job: { company: r.company, title: r.title, workplace: r.workplace as never }, decision: r.decision, reason: r.skip_reason }));
}
