/**
 * One crawl right now, without the scheduler:
 *   DATABASE_URL=... pnpm --filter @air/worker once [--details N] [--query Python]
 *   DATABASE_URL=... pnpm --filter @air/worker once --boards     company career pages only
 *   DATABASE_URL=... pnpm --filter @air/worker once --feeds [--pages 1]     job sites with open feeds only
 */
import { feedsOn } from "@air/core";
import { connect, migrate, seedBoards } from "@air/db";
import { http } from "./http.js";
import { crawlBoards, crawlDjinni, crawlFeeds, enrichDjinni } from "./tasks.js";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const log = (...a: unknown[]) => console.error(new Date().toISOString().slice(11, 19), ...a);
const sql = connect();
await migrate(sql);
if (process.argv.includes("--boards")) {
  await seedBoards(sql);
  console.log(JSON.stringify(await crawlBoards(sql, { fetch: http, log })));
  await sql.end();
  process.exit(0);
}
if (process.argv.includes("--feeds")) {
  console.log(JSON.stringify(await crawlFeeds(sql, { fetch: http, log, himalayasKey: process.env.HIMALAYAS_API_KEY, feeds: feedsOn(process.env.FEEDS_AGREED), ...(arg("--pages") && { pages: Number(arg("--pages")) }) })));
  await sql.end();
  process.exit(0);
}
const only = arg("--query");
if (only) await sql`update crawl_queries set active = (query = ${only}) where source = 'djinni'`;
console.log(JSON.stringify(await crawlDjinni(sql, { fetch: http, log })));
const n = Number(arg("--details") ?? 0);
if (n) console.log(JSON.stringify(await enrichDjinni(sql, { fetch: http, log, limit: n })));
if (only) await sql`update crawl_queries set active = true where source = 'djinni'`;
await sql.end();
