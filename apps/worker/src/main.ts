/**
 * Background worker: crawls Djinni on a schedule and enriches jobs with stats.
 *   DATABASE_URL=... pnpm --filter @air/worker start
 */
import { PgBoss } from "pg-boss";
import { sendAllDigests, sendReminders, sendWeeklyCoach, telegram } from "@air/bot";
import { connect, digestRecipients, migrate } from "@air/db";
import { http } from "./http.js";
import { crawlDjinni, crawlDou, crawlJooble, enrichDjinni } from "./tasks.js";

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const sql = connect(url);
await migrate(sql);
const boss = new PgBoss(url);
boss.on("error", (e) => log("pg-boss", e));
await boss.start();

const Q = { crawl: "crawl-djinni", enrich: "enrich-djinni", dou: "crawl-dou", digest: "daily-digest", jooble: "crawl-jooble", remind: "reminders", coach: "weekly-coach" } as const;
for (const name of Object.values(Q)) await boss.createQueue(name, { policy: "singleton" });

// Twice a day, Kyiv time: early morning for the daily digest, and mid-afternoon.
await boss.schedule(Q.crawl, "0 5,14 * * *", null, { tz: "Europe/Kyiv" });
// Digest after the morning crawl and its stats have landed.
const token = process.env.TELEGRAM_BOT_TOKEN;
if (token) {
  await boss.schedule(Q.digest, "0 9 * * *", null, { tz: "Europe/Kyiv" });
  await boss.schedule(Q.remind, "0 11 * * *", null, { tz: "Europe/Kyiv" });
  await boss.schedule(Q.coach, "0 10 * * 1", null, { tz: "Europe/Kyiv" });
}
const joobleKey = process.env.JOOBLE_API_KEY;
if (joobleKey) await boss.schedule(Q.jooble, "15 5 * * *", null, { tz: "Europe/Kyiv" });
if (process.env.DOU_ENABLED === "1") await boss.schedule(Q.dou, "30 5 * * *", null, { tz: "Europe/Kyiv" });

await boss.work(Q.crawl, async () => {
  const r = await crawlDjinni(sql, { fetch: http, log });
  log("crawl done", r);
  await boss.send(Q.enrich, {});
  return r;
});
await boss.work(Q.enrich, async () => enrichDjinni(sql, { fetch: http, log }));
if (token) {
  const tg = telegram(token);
  await boss.work(Q.digest, async () => sendAllDigests(sql, tg, await digestRecipients(sql), log));
  await boss.work(Q.remind, async () => sendReminders(sql, tg, new Date(), log));
  await boss.work(Q.coach, async () => sendWeeklyCoach(sql, tg, new Date(), log));
}
if (joobleKey) await boss.work(Q.jooble, async () => crawlJooble(sql, { fetch: http, key: joobleKey, log }));
await boss.work(Q.dou, async () => crawlDou(sql, { fetch: http, log }));

log("worker up");
const stop = async () => { await boss.stop(); await sql.end(); process.exit(0); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
