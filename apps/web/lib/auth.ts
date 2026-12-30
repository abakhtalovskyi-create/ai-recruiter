import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { type Account, type SessionUser, ensureProfile, sessionAccount } from "@air/db";
import { sql } from "./db";

/**
 * Our own sessions: a signed, http-only cookie with the user id, the session version
 * and an expiry. Every request also checks the account, so deleting, blocking or a new
 * password ends old sessions at once.
 */
const COOKIE = "air_session";
const MAX_AGE = 60 * 60 * 24 * 30;
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET (32+ chars) is required");
  return s;
};
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

function read(raw: string | undefined): { id: string; v: number } | null {
  const [body, mac] = (raw ?? "").split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as { id: string; v?: number; exp: number };
    return s.exp > Date.now() / 1000 && s.v ? { id: s.id, v: s.v } : null;
  } catch { return null; }
}

export const currentUser = cache(async (): Promise<Account | null> => {
  const s = read((await cookies()).get(COOKIE)?.value);
  return (s && (await sessionAccount(sql, s.id, s.v))) || null;
});

/** For pages and actions behind login: the user, with a profile row ready. */
export async function requireUser(): Promise<Account> {
  const u = await currentUser();
  if (!u) redirect("/login");
  await ensureProfile(sql, u.id);
  return u;
}

/** Everyone else gets a plain 404: the panel does not announce itself. */
export async function requireAdmin(): Promise<Account> {
  const u = await currentUser();
  if (!u?.isAdmin) notFound();
  return u;
}

export async function startSession(u: SessionUser): Promise<void> {
  const body = Buffer.from(JSON.stringify({ id: u.id, v: u.version, exp: Math.floor(Date.now() / 1000) + MAX_AGE })).toString("base64url");
  (await cookies()).set(COOKIE, [body, sign(body)].join("."), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE, secure: (process.env.APP_URL ?? "").startsWith("https://"),
  });
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** The visitor's address as our own proxy saw it: the last entry, because earlier ones can be forged. */
export async function clientIp(): Promise<string | undefined> {
  return (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || undefined;
}
