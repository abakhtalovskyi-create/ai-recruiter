import { createHash, randomBytes, randomUUID, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { type Locale, isLocale } from "@air/core";
import type { Sql } from "./client.js";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;
const WINDOW_MS = 15 * 60_000;
const PER_EMAIL = 8, PER_IP = 40, REGISTER_PER_IP = 120, RESET_PER_EMAIL = 3, RESET_PER_IP = 20;
// Mobile operators put thousands of people behind one address, so the limit per address only stops a flood.

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return ["scrypt", salt.toString("base64url"), hash.toString("base64url")].join("$");
}

export async function checkPassword(pw: string, stored: string | null): Promise<boolean> {
  const [alg, salt, hash] = (stored ?? "").split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = await scrypt(pw, Buffer.from(salt, "base64url"), want.length);
  return timingSafeEqual(want, got);
}

/** Checked against for unknown emails, so they take as long as known ones. */
const DUMMY = hashPassword(randomUUID());

export interface SessionUser { id: string; email: string; version: number }
export type AuthReason = "wrong_password" | "weak_password" | "too_many" | "taken" | "blocked";
export type LoginResult = { ok: true; user: SessionUser } | { ok: false; reason: AuthReason };
export interface AuthOpts { ip?: string; now?: Date }

const clean = (email: string) => email.trim().toLowerCase();
const okPassword = (pw: string) => pw.length >= MIN_PASSWORD && pw.length <= MAX_PASSWORD;

/** At most 8 failed tries per email and 40 per address in 15 minutes. */
export async function login(sql: Sql, emailRaw: string, password: string, o: AuthOpts = {}): Promise<LoginResult> {
  const email = clean(emailRaw), now = o.now ?? new Date(), ip = o.ip ?? null;
  const since = new Date(now.getTime() - WINDOW_MS);
  const [tries] = await sql<{ by_email: number; by_ip: number }[]>`
    select count(*) filter (where email = ${email})::int as by_email, count(*) filter (where ip = ${ip})::int as by_ip
    from login_attempts where kind = 'login' and at > ${since} and (email = ${email} or ip = ${ip})`;
  if (tries!.by_email >= PER_EMAIL || tries!.by_ip >= PER_IP) return { ok: false, reason: "too_many" };

  const [u] = await sql<{ id: string; password_hash: string | null; blocked_at: Date | null; session_version: number }[]>`
    select id, password_hash, blocked_at, session_version from auth.users where lower(email) = ${email}`;
  const good = await checkPassword(password.slice(0, MAX_PASSWORD + 1), u?.password_hash ?? (await DUMMY));
  if (!u || !good) {
    await sql`insert into login_attempts (email, ip, at) values (${email}, ${ip}, ${now})`;
    return { ok: false, reason: "wrong_password" };
  }
  if (u.blocked_at) return { ok: false, reason: "blocked" };
  return { ok: true, user: { id: u.id, email, version: u.session_version } };
}

export async function register(sql: Sql, emailRaw: string, password: string, o: AuthOpts = {}): Promise<LoginResult> {
  const email = clean(emailRaw), now = o.now ?? new Date(), ip = o.ip ?? null;
  if (!okPassword(password)) return { ok: false, reason: "weak_password" };
  if (ip) {
    const since = new Date(now.getTime() - 4 * WINDOW_MS);
    const [n] = await sql<{ n: number }[]>`select count(*)::int as n from login_attempts where kind = 'register' and ip = ${ip} and at > ${since}`;
    if (n!.n >= REGISTER_PER_IP) return { ok: false, reason: "too_many" };
    await sql`insert into login_attempts (email, ip, kind, at) values (${email}, ${ip}, 'register', ${now})`;
  }
  const id = randomUUID();
  const r = await sql`insert into auth.users (id, email, password_hash) values (${id}, ${email}, ${await hashPassword(password)})
    on conflict (lower(email)) do nothing`;
  if (!r.count) return { ok: false, reason: "taken" };
  return { ok: true, user: { id, email, version: 1 } };
}

export interface Account { id: string; email: string; isAdmin: boolean; locale: Locale | null; tz: string | null; country: string | null }

/** The account behind a session cookie; undefined when deleted, blocked or signed out everywhere. */
export async function sessionAccount(sql: Sql, id: string, version: number): Promise<Account | undefined> {
  const [u] = await sql<{ id: string; email: string; is_admin: boolean; locale: string | null; tz: string | null; country: string | null; stale: boolean }[]>`
    select id, email, is_admin, locale, tz, country, (last_seen_at is null or last_seen_at < now() - interval '10 minutes') as stale
    from auth.users where id = ${id} and session_version = ${version} and blocked_at is null`;
  if (!u) return undefined;
  if (u.stale) await sql`update auth.users set last_seen_at = now() where id = ${id}`;
  return { id: u.id, email: u.email, isAdmin: u.is_admin, locale: isLocale(u.locale) ? u.locale : null, tz: u.tz, country: u.country };
}

/** Sets a new password and signs out every other session. Returns the new session version. */
export async function setPassword(sql: Sql, userId: string, password: string): Promise<number | undefined> {
  if (!okPassword(password)) return undefined;
  const [r] = await sql<{ session_version: number }[]>`update auth.users
    set password_hash = ${await hashPassword(password)}, session_version = session_version + 1 where id = ${userId} returning session_version`;
  return r?.session_version;
}

export async function changePassword(sql: Sql, userId: string, current: string, next: string): Promise<{ ok: true; version: number } | { ok: false; reason: AuthReason }> {
  if (!okPassword(next)) return { ok: false, reason: "weak_password" };
  const [u] = await sql<{ password_hash: string | null }[]>`select password_hash from auth.users where id = ${userId}`;
  if (!u || !(await checkPassword(current, u.password_hash))) return { ok: false, reason: "wrong_password" };
  return { ok: true, version: (await setPassword(sql, userId, next))! };
}

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** Whether this address may ask for another reset letter now; a yes is counted. */
export async function mayAskReset(sql: Sql, emailRaw: string, o: AuthOpts = {}): Promise<boolean> {
  const email = clean(emailRaw), now = o.now ?? new Date(), ip = o.ip ?? null, since = new Date(now.getTime() - 4 * WINDOW_MS);
  const [n] = await sql<{ e: number; i: number }[]>`select count(*) filter (where email = ${email})::int as e, count(*) filter (where ip = ${ip})::int as i
    from login_attempts where kind = 'reset' and at > ${since} and (email = ${email} or ip = ${ip})`;
  if (n!.e >= RESET_PER_EMAIL || n!.i >= RESET_PER_IP) return false;
  await sql`insert into login_attempts (email, ip, kind, at) values (${email}, ${ip}, 'reset', ${now})`;
  return true;
}
export async function userByEmail(sql: Sql, email: string): Promise<{ id: string; email: string } | undefined> {
  const [u] = await sql<{ id: string; email: string }[]>`select id, email from auth.users where lower(email) = ${clean(email)} and blocked_at is null`;
  return u;
}

/** One-time link token, valid 24 hours. Sent by mail, or passed on by an admin when mail is not set up. */
export async function createReset(sql: Sql, userId: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await sql`delete from password_resets where user_id = ${userId}`;
  await sql`insert into password_resets (token_hash, user_id, expires_at) values (${sha(token)}, ${userId}, ${new Date(now.getTime() + 86_400_000)})`;
  return token;
}

export async function resetValid(sql: Sql, token: string, now = new Date()): Promise<boolean> {
  const [r] = await sql`select 1 from password_resets where token_hash = ${sha(token)} and used_at is null and expires_at > ${now}`;
  return !!r;
}

export async function useReset(sql: Sql, token: string, password: string, now = new Date()): Promise<LoginResult | { ok: false; reason: "expired" }> {
  if (!okPassword(password)) return { ok: false, reason: "weak_password" };
  const [r] = await sql<{ user_id: string }[]>`update password_resets set used_at = ${now}
    where token_hash = ${sha(token)} and used_at is null and expires_at > ${now} returning user_id`;
  if (!r) return { ok: false, reason: "expired" };
  const version = await setPassword(sql, r.user_id, password);
  const [u] = await sql<{ email: string; blocked_at: Date | null }[]>`select email, blocked_at from auth.users where id = ${r.user_id}`;
  if (u!.blocked_at) return { ok: false, reason: "blocked" };
  await sql`delete from login_attempts where email = ${u!.email}`;
  return { ok: true, user: { id: r.user_id, email: u!.email, version: version! } };
}

/** Removes the login itself; profile data is deleted separately (deleteUserData). */
export async function deleteLogin(sql: Sql, userId: string): Promise<void> {
  await sql`delete from login_attempts where email = (select lower(email) from auth.users where id = ${userId})`;
  await sql`delete from auth.users where id = ${userId}`;
}

/** Addresses are only kept for the lockout; called by the worker. */
export async function cleanAuth(sql: Sql, now = new Date()): Promise<void> {
  const day = new Date(now.getTime() - 86_400_000);
  await sql`delete from login_attempts where at < ${day}`;
  await sql`delete from password_resets where expires_at < ${day}`;
}
