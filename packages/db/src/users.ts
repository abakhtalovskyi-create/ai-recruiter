import { randomBytes, randomUUID, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Sql } from "./client.js";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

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

export type LoginResult =
  | { ok: true; user: { id: string; email: string }; created: boolean }
  | { ok: false; reason: "wrong_password" | "weak_password" | "too_many" };

/**
 * One form for both: a new email creates the account, a known one checks the password.
 * At most 8 failed tries per email in 15 minutes.
 */
export async function loginOrRegister(sql: Sql, emailRaw: string, password: string, now = new Date()): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase();
  const since = new Date(now.getTime() - 15 * 60_000);
  const [tries] = await sql<{ n: number }[]>`select count(*)::int as n from login_attempts where email = ${email} and at > ${since}`;
  if ((tries?.n ?? 0) >= 8) return { ok: false, reason: "too_many" };
  const [u] = await sql<{ id: string; password_hash: string | null }[]>`select id, password_hash from auth.users where lower(email) = ${email}`;
  if (!u) {
    if (password.length < 8) return { ok: false, reason: "weak_password" };
    const id = randomUUID();
    await sql`insert into auth.users (id, email, password_hash) values (${id}, ${email}, ${await hashPassword(password)})`;
    return { ok: true, user: { id, email }, created: true };
  }
  if (!(await checkPassword(password, u.password_hash))) {
    await sql`insert into login_attempts (email, at) values (${email}, ${now})`;
    return { ok: false, reason: "wrong_password" };
  }
  return { ok: true, user: { id: u.id, email }, created: false };
}

/** Removes the login itself; profile data is deleted separately (deleteUserData). */
export async function deleteLogin(sql: Sql, userId: string): Promise<void> {
  await sql`delete from auth.users where id = ${userId}`;
}
