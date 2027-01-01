import { type T } from "@air/core";
import { type Sql, dueReminders, hasAccess, localTime, markGhosted, userByChat, voiceOf } from "@air/db";
import type { Call, Keyboard } from "./api.js";

export const statusKeyboard = (t: T, appId: string): Keyboard => ({
  inline_keyboard: [
    [{ text: t("They replied"), callback_data: `st:screen:${appId}` }, { text: t("Interview"), callback_data: `st:interview:${appId}` }],
    [{ text: t("Rejected"), callback_data: `st:rejected:${appId}` }, { text: t("Silence so far"), callback_data: `st:submitted:${appId}` }],
  ],
});

/** Hourly, for those where the clock shows this hour (at: null asks everybody): close out silent applications, then nudge where a follow-up is due. */
export async function sendReminders(sql: Sql, tg: Call, now = new Date(), log = (..._: unknown[]) => {}, at: number | null = null) {
  const ghosted = await markGhosted(sql, now);
  let sent = 0;
  for (const r of await dueReminders(sql, now)) {
    // Part of the subscription. The cabinet shows the same reminder to everyone.
    const who = await userByChat(sql, r.chatId);
    if (!who) continue;
    const { t, tz } = await voiceOf(sql, who);
    if ((at !== null && localTime(tz, now).hour !== at) || !(await hasAccess(sql, who, now))) continue;
    const text = r.status === "submitted"
      ? t("{days, plural, one{# day} other{# days}} ago you applied for “{title}” at {company}. Any answer? If not, this is the time to write the recruiter a short note: remind them of yourself and add one fact about a result.", { days: r.days, title: r.title, company: r.company })
      : t("How is “{title}” at {company} going? Update the status, so that I advise better where to apply next.", { title: r.title, company: r.company });
    try { await tg("sendMessage", { chat_id: r.chatId, text, reply_markup: statusKeyboard(t, r.appId) }); sent++; }
    catch (e) { log("reminder fail", r.appId, String(e)); }
    await new Promise((res) => setTimeout(res, 100));
  }
  return { ghosted, sent };
}
