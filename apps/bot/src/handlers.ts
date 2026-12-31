import { type Sql, hasAccess, setStatus, linkTelegram, readLinkToken, setDecision, unlinkTelegram, userByChat } from "@air/db";
import { SKIP_REASONS, type SkipReason } from "@air/core";
import type { Call, Update } from "./api.js";
import { reasonKeyboard, sendDigest } from "./digest.js";

export interface BotCtx { sql: Sql; tg: Call; secret: string; appUrl: string; now?: () => Date }

const HELP = (appUrl: string) =>
  `Я надсилаю нові вакансії, які тобі справді підходять і де відповідають.\n\nЩоб почати, завантаж резюме і натисни «Підключити Telegram» у кабінеті: ${appUrl}/app\n\nКоманди: /digest — добірка зараз, /stop — більше не надсилати.`;

export async function handleUpdate(ctx: BotCtx, u: Update): Promise<void> {
  const now = ctx.now?.() ?? new Date();
  if (u.callback_query) {
    const q = u.callback_query, chatId = q.message?.chat.id;
    const userId = chatId != null ? await userByChat(ctx.sql, chatId) : undefined;
    const data = q.data ?? "";
    const pick = /^([as]):(.+)$/.exec(data), why = /^r:([a-z]+):(.+)$/.exec(data);
    const st = /^st:(screen|interview|rejected|submitted):([0-9a-f-]{36})$/.exec(data);
    if (userId && q.message && st) {
      await setStatus(ctx.sql, userId, st[2]!, st[1] as "screen" | "interview" | "rejected" | "submitted", now);
      const ua = { screen: "Відповіли", interview: "Інтерв’ю", rejected: "Відмова", submitted: "Поки тиша" }[st[1] as "screen"];
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: st[1] === "interview" ? "Вітаю! Підготовка до інтерв’ю вже на сторінці вакансії в кабінеті." : "Записав." });
      await ctx.tg("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: ua, callback_data: "noop" }]] } });
      return;
    }
    if (!userId || !q.message || (!pick && !why)) { await ctx.tg("answerCallbackQuery", { callback_query_id: q.id }); return; }
    const mark = (text: string) => ctx.tg("editMessageReplyMarkup", {
      chat_id: chatId, message_id: q.message!.message_id, reply_markup: { inline_keyboard: [[{ text, callback_data: "noop" }]] },
    });
    if (pick?.[1] === "a") {
      await setDecision(ctx.sql, userId, pick[2]!, "apply");
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: "Записав. Удачі з відгуком!" });
      await mark("✅ Подаюсь");
      await ctx.tg("sendMessage", { chat_id: chatId, text: `Текст відгуку з твоїх фактів і кнопка «Заявку надіслано» тут: ${ctx.appUrl}/app/jobs/${encodeURIComponent(pick[2]!)}` });
    } else if (pick) {
      await setDecision(ctx.sql, userId, pick[2]!, "skip");
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: "Що не так? Так наступні добірки будуть точнішими." });
      await ctx.tg("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message.message_id, reply_markup: reasonKeyboard(pick[2]!) });
    } else if (why) {
      const code = why[1]! in SKIP_REASONS ? (why[1] as SkipReason) : "other";
      await setDecision(ctx.sql, userId, why[2]!, "skip", code);
      await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: "Дякую, врахую." });
      await mark(`✖️ ${SKIP_REASONS[code]}`);
    }
    return;
  }

  const msg = u.message;
  if (!msg?.text || msg.chat.type !== "private") return;
  const chatId = msg.chat.id;
  const [cmd, arg] = msg.text.trim().split(/\s+/, 2);

  if (cmd === "/start" && arg) {
    const userId = readLinkToken(arg, ctx.secret);
    if (!userId || !(await linkTelegram(ctx.sql, userId, chatId))) {
      await ctx.tg("sendMessage", { chat_id: chatId, text: `Посилання не спрацювало. Відкрий кабінет і натисни «Підключити Telegram» ще раз: ${ctx.appUrl}/app` });
      return;
    }
    await ctx.tg("sendMessage", { chat_id: chatId, text: `Готово, Telegram підключено. Добірка приходитиме ${(await hasAccess(ctx.sql, userId, now)) ? "щоранку" : "щопонеділка"} о 9:00. Ось перша:` });
    await sendDigest(ctx.sql, ctx.tg, userId, chatId, now);
    return;
  }
  if (cmd === "/stop") {
    await unlinkTelegram(ctx.sql, chatId);
    await ctx.tg("sendMessage", { chat_id: chatId, text: "Більше не надсилатиму. Підключити знову можна в кабінеті." });
    return;
  }
  if (cmd === "/digest") {
    const userId = await userByChat(ctx.sql, chatId);
    if (userId) await sendDigest(ctx.sql, ctx.tg, userId, chatId, now);
    else await ctx.tg("sendMessage", { chat_id: chatId, text: HELP(ctx.appUrl) });
    return;
  }
  await ctx.tg("sendMessage", { chat_id: chatId, text: HELP(ctx.appUrl) });
}
