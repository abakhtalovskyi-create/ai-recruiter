import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ensureProfile } from "@air/db";
import { sql } from "./db";

export interface User { id: string; email: string }

/** Our own sessions: a signed, http-only cookie holding the user id and an expiry. */
const COOKIE = "air_session";
const MAX_AGE = 60 * 60 * 24 * 30;
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET (32+ chars) is required");
  return s;
};
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

function read(raw: string | undefined): User | null {
  if (!raw) return null;
  const [body, mac] = raw.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as User & { exp: number };
    return s.exp > Date.now() / 1000 ? { id: s.id, email: s.email } : null;
  } catch { return null; }
}

export async function currentUser(): Promise<User | null> {
  return read((await cookies()).get(COOKIE)?.value);
}

/** For pages and actions behind login: the user, with a profile row ready. */
export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  await ensureProfile(sql, u.id);
  return u;
}

export async function startSession(u: User): Promise<void> {
  const body = Buffer.from(JSON.stringify({ ...u, exp: Math.floor(Date.now() / 1000) + MAX_AGE })).toString("base64url");
  (await cookies()).set(COOKIE, [body, sign(body)].join("."), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE, secure: (process.env.APP_URL ?? "").startsWith("https://"),
  });
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
