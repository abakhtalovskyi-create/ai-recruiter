import { type Sql, hasAccess, setStatus, linkTelegram, readLinkToken, setDecision, unlinkTelegram, userByChat, voiceOf } from "@air/db";
import { SKIP_REASONS, type SkipReason, type T, toLocale, translator } from "@air/core";
import type { Call, Update } from "./api.js";
import { reasonKeyboard, sendDigest } from "./digest.js";

export interface BotCtx { sql: Sql; tg: Call; secret: string; appUrl: string; now?: () => Date }

const HELP = (t: T, appUrl: string) =>
  t("I send you new jobs that really fit you and where the light is on.\n\nTo start, upload your CV and press “Connect Telegram” in your account: {appUrl}/app\n\nCommands: /digest — a list right now, /stop — send nothing more.", { appUrl });

export async function handleUpdate(ctx: BotCtx, u: Update): Promise<void> {
  const now = ctx.now?.() ?? new Date();
  if (u.callback_query) {
    const q = u.callback_query, chatId = q.message?.chat.id;
    const userId = chatId != null ? await userByChat(ctx.sql, chatId) : undefined;
    const data = q.data ?? "", t = userId ? (await voiceOf(ctx.sql, userId)).t : translator("en");
    const pick = /^([as]):(.+)$/.exec(data), why = /^r:([a-z]+):(.+)$/.exec(data);
    const st = /^st:(screen|interview|rejected|submitted):([0-9a-f-]{36})$/.exec(data);
    if (userId && q.message && st) {
      await setStatus(ctx.sql, userId, st[2]!, st[1] as "screen" | "interview" | "rejected" | "submitted", now);
      const told = { screen: t("They replied"), interview: t("Interview"), rejected: t("Rejected"), submitted: t("Silence so far") }[st[1] as "screen"];
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: st[1] === "interview" ? t("Congratulations! Notes for the interview are already on the job page in your account.") : t("Noted.") });
      await ctx.tg("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: told, callback_data: "noop" }]] } });
      return;
    }
    if (!userId || !q.message || (!pick && !why)) { await ctx.tg("answerCallbackQuery", { callback_query_id: q.id }); return; }
    const mark = (text: string) => ctx.tg("editMessageReplyMarkup", {
      chat_id: chatId, message_id: q.message!.message_id, reply_markup: { inline_keyboard: [[{ text, callback_data: "noop" }]] },
    });
    if (pick?.[1] === "a") {
      await setDecision(ctx.sql, userId, pick[2]!, "apply");
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: t("Noted. Good luck with this one!") });
      await mark(t("✅ Applying"));
      await ctx.tg("sendMessage", { chat_id: chatId, text: t("A letter from your facts and the “I’ve sent it” button are here: {appUrl}/app/jobs/{pick}", { appUrl: ctx.appUrl, pick: encodeURIComponent(pick[2]!) }) });
    } else if (pick) {
      await setDecision(ctx.sql, userId, pick[2]!, "skip");
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: t("What’s wrong with it? This makes the next lists closer.") });
      await ctx.tg("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message.message_id, reply_markup: reasonKeyboard(t, pick[2]!) });
    } else if (why) {
      const code = why[1]! in SKIP_REASONS ? (why[1] as SkipReason) : "other";
      await setDecision(ctx.sql, userId, why[2]!, "skip", code);
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: t("Thanks, I’ll keep that in mind.") });
      await mark(`✖️ ${t(SKIP_REASONS[code])}`);
    }
    return;
  }

  const msg = u.message;
  if (!msg?.text || msg.chat.type !== "private") return;
  const chatId = msg.chat.id;
  const linked = await userByChat(ctx.sql, chatId);
  // Until the chat is linked we only know the language of the person's Telegram.
  let t = linked ? (await voiceOf(ctx.sql, linked)).t : translator(toLocale(msg.from?.language_code?.slice(0, 2)));
  const [cmd, arg] = msg.text.trim().split(/\s+/, 2);

  if (cmd === "/start" && arg) {
    const userId = readLinkToken(arg, ctx.secret);
    if (!userId || !(await linkTelegram(ctx.sql, userId, chatId))) {
      await ctx.tg("sendMessage", { chat_id: chatId, text: t("The link didn’t work. Open your account and press “Connect Telegram” again: {appUrl}/app", { appUrl: ctx.appUrl }) });
      return;
    }
    t = (await voiceOf(ctx.sql, userId)).t;
    await ctx.tg("sendMessage", { chat_id: chatId, text: t("Done, Telegram is connected. The list will come {now} at 9:00. Here is the first one:", { now: (await hasAccess(ctx.sql, userId, now)) ? t("every morning") : t("every Monday") }) });
    await sendDigest(ctx.sql, ctx.tg, userId, chatId, t, now);
    return;
  }
  if (cmd === "/stop") {
    await unlinkTelegram(ctx.sql, chatId);
    await ctx.tg("sendMessage", { chat_id: chatId, text: t("I won’t send anything more. You can connect again in your account.") });
    return;
  }
  if (cmd === "/digest") {
    if (linked) await sendDigest(ctx.sql, ctx.tg, linked, chatId, t, now);
    else await ctx.tg("sendMessage", { chat_id: chatId, text: HELP(t, ctx.appUrl) });
    return;
  }
  await ctx.tg("sendMessage", { chat_id: chatId, text: HELP(t, ctx.appUrl) });
}
