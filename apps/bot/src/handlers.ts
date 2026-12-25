import { type Sql, linkTelegram, readLinkToken, setDecision, unlinkTelegram, userByChat } from "@air/db";
import type { Call, Update } from "./api.js";
import { sendDigest } from "./digest.js";

export interface BotCtx { sql: Sql; tg: Call; secret: string; appUrl: string; now?: () => Date }

const HELP = (appUrl: string) =>
  `Я надсилаю щоранку кілька вакансій, які тобі справді підходять.\n\nЩоб почати, завантаж резюме і натисни «Підключити Telegram» у кабінеті: ${appUrl}/app\n\nКоманди: /digest — добірка зараз, /stop — більше не надсилати.`;

export async function handleUpdate(ctx: BotCtx, u: Update): Promise<void> {
  const now = ctx.now?.() ?? new Date();
  if (u.callback_query) {
    const q = u.callback_query, chatId = q.message?.chat.id;
    const m = /^([as]):(.+)$/.exec(q.data ?? "");
    const userId = chatId != null ? await userByChat(ctx.sql, chatId) : undefined;
    if (!m || !userId || !q.message) { await ctx.tg("answerCallbackQuery", { callback_query_id: q.id }); return; }
    const apply = m[1] === "a";
    await setDecision(ctx.sql, userId, m[2]!, apply ? "apply" : "skip");
    await ctx.tg("answerCallbackQuery", { callback_query_id: q.id, text: apply ? "Записав. Удачі з відгуком!" : "Зрозумів, такого менше." });
    await ctx.tg("editMessageReplyMarkup", {
      chat_id: chatId, message_id: q.message.message_id,
      reply_markup: { inline_keyboard: [[{ text: apply ? "✅ Подаюсь" : "✖️ Не те", callback_data: "noop" }]] },
    });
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
    await ctx.tg("sendMessage", { chat_id: chatId, text: "Готово, Telegram підключено. Щоранку о 9:00 надсилатиму вакансії під тебе. Ось перша добірка:" });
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
