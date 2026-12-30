import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** For Docker's health check: the site is up and reaches its database. */
export async function GET() {
  try { await sql`select 1`; return new Response("ok"); } catch { return new Response("database", { status: 503 }); }
}
