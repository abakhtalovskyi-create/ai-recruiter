import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ensureProfile } from "@air/db";
import { sql } from "./db";

export interface User { id: string; email: string }

/**
 * Two modes:
 * - Supabase Auth (NEXT_PUBLIC_SUPABASE_URL set): magic link by email.
 * - Dev login (AUTH_DEV=1, local only): email in, signed cookie out, no email sent.
 */
export const supabaseEnabled = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL;
const devEnabled = () => process.env.AUTH_DEV === "1" && !supabaseEnabled();

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { for (const c of list) store.set(c.name, c.value, c.options); } catch { /* read-only in server components */ }
      },
    },
  });
}

const DEV_COOKIE = "air_dev_session";
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET (32+ chars) is required for dev login");
  return s;
};
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

function readDev(raw: string | undefined): User | null {
  if (!raw) return null;
  const [body, mac] = raw.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()) as User; } catch { return null; }
}

export async function currentUser(): Promise<User | null> {
  if (supabaseEnabled()) {
    const { data } = await (await supabaseServer()).auth.getUser();
    return data.user ? { id: data.user.id, email: data.user.email ?? "" } : null;
  }
  if (devEnabled()) return readDev((await cookies()).get(DEV_COOKIE)?.value);
  return null;
}

/** For pages and actions behind login: the user, with a profile row ready. */
export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  await ensureProfile(sql, u.id);
  return u;
}

/** Dev login: the same email always maps to the same user id. */
export async function devSignIn(email: string): Promise<void> {
  if (!devEnabled()) throw new Error("dev login is off");
  const [row] = await sql<{ id: string }[]>`select id from auth.users where email = ${email}`.catch(() => [] as { id: string }[]);
  let id = row?.id;
  if (!id) {
    id = randomUUID();
    // The local auth stub has (id) only; add email so the mapping sticks.
    await sql`alter table auth.users add column if not exists email text unique`;
    await sql`insert into auth.users (id, email) values (${id}, ${email})`;
  }
  const body = Buffer.from(JSON.stringify({ id, email })).toString("base64url");
  (await cookies()).set(DEV_COOKIE, `${body}.${sign(body)}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function signOut(): Promise<void> {
  if (supabaseEnabled()) await (await supabaseServer()).auth.signOut();
  (await cookies()).delete(DEV_COOKIE);
}
