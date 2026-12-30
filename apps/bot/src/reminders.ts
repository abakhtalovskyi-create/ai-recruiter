import { type Sql, dueReminders, markGhosted } from "@air/db";
import type { Call, Keyboard } from "./api.js";

export const statusKeyboard = (appId: string): Keyboard => ({
  inline_keyboard: [
    [{ text: "Відповіли", callback_data: `st:screen:${appId}` }, { text: "Інтервʼю", callback_data: `st:interview:${appId}` }],
    [{ text: "Відмова", callback_data: `st:rejected:${appId}` }, { text: "Поки тиша", callback_data: `st:submitted:${appId}` }],
  ],
});

/** Daily: close out silent applications, then nudge where a follow-up is due. */
export async function sendReminders(sql: Sql, tg: Call, now = new Date(), log = (..._: unknown[]) => {}) {
  const ghosted = await markGhosted(sql, now);
  let sent = 0;
  for (const r of await dueReminders(sql, now)) {
    const text = r.status === "submitted"
      ? `${r.days} дн. тому надіслано заявку на «${r.title}» у ${r.company}. Є відповідь? Якщо ні, саме час коротко написати рекрутеру: нагадати про себе і додати один факт про результат.`
      : `Як справи з «${r.title}» у ${r.company}? Онови статус, щоб я точніше радив, куди подаватися далі.`;
    try { await tg("sendMessage", { chat_id: r.chatId, text, reply_markup: statusKeyboard(r.appId) }); sent++; }
    catch (e) { log("reminder fail", r.appId, String(e)); }
    await new Promise((res) => setTimeout(res, 100));
  }
  return { ghosted, sent };
}
