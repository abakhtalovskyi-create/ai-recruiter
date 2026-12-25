import { type DigestItem, SKIP_REASONS, digestCard, digestIntro, learnPreferences, pickDigest } from "@air/core";
import { type Sql, decisionsFor, hasAccess, loadProfile, openJobs, recordShown, shownJobIds } from "@air/db";
import type { Call, Keyboard } from "./api.js";

export const reasonKeyboard = (jobId: string): Keyboard => ({
  inline_keyboard: Object.entries(SKIP_REASONS).reduce<{ text: string; callback_data: string }[][]>((rows, [code, text], i) => {
    if (i % 2 === 0) rows.push([]);
    rows[rows.length - 1]!.push({ text, callback_data: `r:${code}:${jobId}` });
    return rows;
  }, []),
});

export const decisionKeyboard = (jobId: string): Keyboard => ({
  inline_keyboard: [[{ text: "✅ Подаюсь", callback_data: `a:${jobId}` }, { text: "✖️ Не те", callback_data: `s:${jobId}` }]],
});

/** Builds and sends one person's digest. Returns what was sent (empty: only the "nothing today" note). */
export async function sendDigest(sql: Sql, tg: Call, userId: string, chatId: number, now = new Date(), max = 7): Promise<DigestItem[]> {
  const p = await loadProfile(sql, userId);
  if (!p) return [];
  if (!(await hasAccess(sql, userId, now))) {
    await tg("sendMessage", { chat_id: chatId, text: `Безкоштовні 14 днів закінчилися. Продовжити щоденні добірки: ${process.env.APP_URL ?? ""}/app/billing` });
    return [];
  }
  const confirmed = new Set(p.facts.filter((f) => f.confirmed).map((f) => f.id));
  const profile = { ...p, skills: p.skills.map((s) => ({ ...s, proof: s.proof.filter((id) => confirmed.has(id)) })) };
  const items = pickDigest(profile, await openJobs(sql, { days: 30, now }), { now, shown: await shownJobIds(sql, userId), max, prefs: learnPreferences(await decisionsFor(sql, userId)) });
  await tg("sendMessage", { chat_id: chatId, text: digestIntro(items.length) });
  for (const x of items) {
    await tg("sendMessage", {
      chat_id: chatId, text: digestCard(x), parse_mode: "HTML",
      link_preview_options: { is_disabled: true }, reply_markup: decisionKeyboard(x.job.id),
    });
  }
  await recordShown(sql, userId, items.map((x) => x.match), now);
  return items;
}

/** Everyone linked, one at a time, staying well under Telegram's ~30 messages/second. */
export async function sendAllDigests(sql: Sql, tg: Call, recipients: { userId: string; chatId: number }[], log = (..._: unknown[]) => {}) {
  let sent = 0, failed = 0;
  for (const r of recipients) {
    try { await sendDigest(sql, tg, r.userId, r.chatId); sent++; }
    catch (e) { failed++; log("digest fail", r.userId, String(e)); }
    await new Promise((res) => setTimeout(res, 300));
  }
  return { sent, failed };
}
