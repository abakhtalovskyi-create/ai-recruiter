import postgres from "postgres";

export type Sql = postgres.Sql;

/** One pool per process. DATABASE_URL is the service-role connection (bypasses RLS). */
export function connect(url = process.env.DATABASE_URL): Sql {
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, { max: Number(process.env.DB_POOL ?? 5), onnotice: () => {} });
}
