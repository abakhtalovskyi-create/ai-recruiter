/**
 * Background worker: crawls Djinni on a schedule and enriches jobs with stats.
 *   DATABASE_URL=... pnpm --filter @air/worker start
 */
import { PgBoss } from "pg-boss";
import { sendAllDigests, sendReminders, sendWeeklyCoach, telegram, todaysRecipients } from "@air/bot";
import { checkSubscriptions, cleanAuth, cleanMail, connect, mailOn, migrate, requeueStuckCvs, sendWaitingMail, setStatusKey, takeTasks, wfpFromEnv } from "@air/db";
import { subscriptionNews } from "./billing.js";
import { extractor, parseWaitingCvs } from "./cv.js";
import { http } from "./http.js";
import { smtp } from "./mail.js";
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
// One run reads 300 pages. More runs through the day reach the rest, so reply data covers every vacancy, not only the newest.
await boss.schedule(Q.enrich, "30 */2 * * *", null, { tz: "Europe/Kyiv" });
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
  await boss.work(Q.digest, async () => sendAllDigests(sql, tg, await todaysRecipients(sql), log));
  await boss.work(Q.remind, async () => sendReminders(sql, tg, new Date(), log));
  await boss.work(Q.coach, async () => sendWeeklyCoach(sql, tg, new Date(), log));
}
if (joobleKey) await boss.work(Q.jooble, async () => crawlJooble(sql, { fetch: http, key: joobleKey, log }));
await boss.work(Q.dou, async () => crawlDou(sql, { fetch: http, log }));

// CVs and admin buttons: checked every few seconds, so an uploaded CV starts parsing right away.
const extract = await extractor();
await requeueStuckCvs(sql);
const KIND = { crawl_djinni: Q.crawl, enrich_djinni: Q.enrich, crawl_jooble: Q.jooble } as const;
const mail = mailOn() ? smtp() : undefined, wfp = wfpFromEnv();
let running = true, lastBeat = 0, lastClean = 0;
const loop = (async () => {
  while (running) {
    try {
      if (Date.now() - lastBeat > 30_000) {
        await setStatusKey(sql, "worker", { llm: extract?.mode ?? "none", bot: !!token, jooble: !!joobleKey, mail: !!mail, pay: !!wfp, renew: !!wfp?.password });
        lastBeat = Date.now();
      }
      if (Date.now() - lastClean > 3_600_000) {
        lastClean = Date.now();
        await cleanAuth(sql); await cleanMail(sql);
        if (wfp?.password) { const r = await checkSubscriptions(sql, wfp, { log }); if (r.stopped.length || r.ended) log("subscriptions", r); }
        await subscriptionNews(sql, { tg: token ? telegram(token) : undefined, log });
      }
      for (const kind of await takeTasks(sql)) { log("task", kind); await boss.send(KIND[kind], {}); }
      if (mail) await sendWaitingMail(sql, mail, log);
      if (extract) await parseWaitingCvs(sql, extract.run, { log, alive: () => running });
    } catch (e) { log("loop", String(e)); }
    await new Promise((r) => setTimeout(r, 3000));
  }
})();

log("worker up", { llm: extract?.mode ?? "none" });
const stop = async () => {
  running = false;
  // A CV being parsed may take minutes: don't wait for it, the next start puts it back in the queue.
  await Promise.race([loop, new Promise((r) => setTimeout(r, 4000))]);
  await boss.stop({ graceful: false }); await sql.end({ timeout: 2 }); process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
