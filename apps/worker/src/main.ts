/**
 * Background worker: crawls Djinni on a schedule and enriches jobs with stats.
 *   DATABASE_URL=... pnpm --filter @air/worker start
 */
import { PgBoss } from "pg-boss";
import { connect, migrate } from "@air/db";
import { http } from "./http.js";
import { crawlDjinni, crawlDou, enrichDjinni } from "./tasks.js";

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const sql = connect(url);
await migrate(sql);
const boss = new PgBoss(url);
boss.on("error", (e) => log("pg-boss", e));
await boss.start();

const Q = { crawl: "crawl-djinni", enrich: "enrich-djinni", dou: "crawl-dou" } as const;
for (const name of Object.values(Q)) await boss.createQueue(name, { policy: "singleton" });

// Twice a day, Kyiv time: early morning for the daily digest, and mid-afternoon.
await boss.schedule(Q.crawl, "0 5,14 * * *", null, { tz: "Europe/Kyiv" });
if (process.env.DOU_ENABLED === "1") await boss.schedule(Q.dou, "30 5 * * *", null, { tz: "Europe/Kyiv" });

await boss.work(Q.crawl, async () => {
  const r = await crawlDjinni(sql, { fetch: http, log });
  log("crawl done", r);
  await boss.send(Q.enrich, {});
  return r;
});
await boss.work(Q.enrich, async () => enrichDjinni(sql, { fetch: http, log }));
await boss.work(Q.dou, async () => crawlDou(sql, { fetch: http, log }));

log("worker up");
const stop = async () => { await boss.stop(); await sql.end(); process.exit(0); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
