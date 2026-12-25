/**
 * One crawl right now, without the scheduler:
 *   DATABASE_URL=... pnpm --filter @air/worker once [--details N] [--query Python]
 */
import { connect, migrate } from "@air/db";
import { http } from "./http.js";
import { crawlDjinni, enrichDjinni } from "./tasks.js";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const log = (...a: unknown[]) => console.error(new Date().toISOString().slice(11, 19), ...a);
const sql = connect();
await migrate(sql, { authStub: process.env.AUTH_STUB === "1" });
const only = arg("--query");
if (only) await sql`update crawl_queries set active = (query = ${only}) where source = 'djinni'`;
console.log(JSON.stringify(await crawlDjinni(sql, { fetch: http, log })));
const n = Number(arg("--details") ?? 0);
if (n) console.log(JSON.stringify(await enrichDjinni(sql, { fetch: http, log, limit: n })));
if (only) await sql`update crawl_queries set active = true where source = 'djinni'`;
await sql.end();
