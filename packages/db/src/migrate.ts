import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect, type Sql } from "./client.js";

// Plain path math (not new URL(..., import.meta.url)) so bundlers leave it alone.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "migrations") + "/";

/** Applies migrations/NNNN_*.sql in order, once each. Returns the names it applied. */
export async function migrate(sql: Sql, opts: { authStub?: boolean } = {}): Promise<string[]> {
  await sql`create table if not exists schema_migrations (name text primary key, at timestamptz not null default now())`;
  if (opts.authStub) {
    const [has] = await sql`select 1 from information_schema.schemata where schema_name = 'auth'`;
    if (!has) await sql.unsafe(readFileSync(join(root, "test", "auth_stub.sql"), "utf8"));
  }
  const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
  const applied: string[] = [];
  for (const f of readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort()) {
    if (done.has(f)) continue;
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(dir + f, "utf8"));
      await tx`insert into schema_migrations (name) values (${f})`;
    });
    applied.push(f);
  }
  return applied;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sql = connect();
  const applied = await migrate(sql, { authStub: process.env.AUTH_STUB === "1" });
  console.log(applied.length ? `applied: ${applied.join(", ")}` : "up to date");
  await sql.end();
}
