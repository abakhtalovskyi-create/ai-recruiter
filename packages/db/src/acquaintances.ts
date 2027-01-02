import { type KnownFrom, companyKey, isKnownFrom } from "@air/core";
import type { Sql } from "./client.js";

export type AskStatus = "new" | "asked" | "helped" | "no";
export interface Friend { id: string; name: string; company: string; from: KnownFrom; status: AskStatus; askedAt: Date | null; jobId: string | null }
export const MAX_FRIENDS = 200;
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s), tidy = (s: string, n: number) => s.trim().replace(/\s+/g, " ").slice(0, n);

export async function friendsOf(sql: Sql, userId: string): Promise<Friend[]> {
  const rows = await sql`select * from acquaintances where user_id = ${userId} order by created_at desc, id`;
  return rows.map((r) => ({ id: r.id, name: r.name, company: r.company, from: r.known_from, status: r.status, askedAt: r.asked_at, jobId: r.job_id }));
}

/** ok: saved now or before. bad: a name or a company is missing. full: nobody has that many people to write to. */
export async function addFriend(sql: Sql, userId: string, f: { name: string; company: string; from?: unknown }): Promise<"ok" | "bad" | "full"> {
  const name = tidy(f.name, 80), company = tidy(f.company, 120);
  if (!name || !companyKey(company)) return "bad";
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from acquaintances where user_id = ${userId}`;
  if (n!.n >= MAX_FRIENDS) return "full";
  await sql`insert into acquaintances (user_id, name, company, known_from) values (${userId}, ${name}, ${company}, ${isKnownFrom(f.from) ? f.from : "worked"}) on conflict do nothing`;
  return "ok";
}
export async function removeFriend(sql: Sql, userId: string, id: string): Promise<boolean> {
  return isId(id) && (await sql`delete from acquaintances where id = ${id} and user_id = ${userId}`).count === 1;
}
/** The day of asking stays as it was when the answer comes. */
export async function setAsked(sql: Sql, userId: string, id: string, status: AskStatus, jobId?: string, now = new Date()): Promise<boolean> {
  if (!isId(id) || !["new", "asked", "helped", "no"].includes(status)) return false;
  return (await sql`update acquaintances set status = ${status}, asked_at = ${status === "new" ? null : sql`coalesce(asked_at, ${now})`},
    job_id = ${status === "new" ? null : sql`coalesce((select id from jobs where id = ${jobId ?? null}), job_id)`} where id = ${id} and user_id = ${userId}`).count === 1;
}
