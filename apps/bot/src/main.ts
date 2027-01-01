/**
 * Telegram bot, long polling (no public URL needed):
 *   TELEGRAM_BOT_TOKEN=... DATABASE_URL=... TELEGRAM_LINK_SECRET=... APP_URL=... pnpm --filter @air/bot start
 */
import { LOCALES, type Locale, translator } from "@air/core";
import { connect } from "@air/db";
import { type Update, telegram } from "./api.js";
import { handleUpdate } from "./handlers.js";

const need = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`${k} is not set`); return v; };
const tg = telegram(need("TELEGRAM_BOT_TOKEN"));
const ctx = { sql: connect(), tg, secret: need("TELEGRAM_LINK_SECRET"), appUrl: need("APP_URL") };
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

// The menu is in the language of the person's Telegram; without a language_code it is the one for everybody else.
for (const locale of Object.keys(LOCALES) as Locale[]) {
  const t = translator(locale);
  await tg("setMyCommands", { commands: [{ command: "digest", description: t("A list of jobs now") }, { command: "stop", description: t("Stop sending") }], ...(locale !== "en" && { language_code: locale }) });
}

let offset = 0, running = true;
process.on("SIGTERM", () => { running = false; });
process.on("SIGINT", () => { running = false; });
log("bot up");
while (running) {
  try {
    const updates = await tg<Update[]>("getUpdates", { offset, timeout: 50, allowed_updates: ["message", "callback_query"] });
    for (const u of updates) {
      offset = u.update_id + 1;
      try { await handleUpdate(ctx, u); } catch (e) { log("update fail", u.update_id, String(e)); }
    }
  } catch (e) {
    const wait = ((e as { retryAfter?: number }).retryAfter ?? 5) * 1000;
    log("poll fail", String(e));
    await new Promise((r) => setTimeout(r, wait));
  }
}
await ctx.sql.end();
