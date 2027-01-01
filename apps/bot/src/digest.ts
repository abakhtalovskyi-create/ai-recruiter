import { type DigestItem, type T, SKIP_REASONS, digestCard, digestIntro, learnPreferences, pickDigest, translator } from "@air/core";
import { type Recipient, type Sql, decisionsFor, digestRecipients, hasAccess, loadProfile, localTime, openJobs, paywall, recordShown, shownJobIds } from "@air/db";
import type { Call, Keyboard } from "./api.js";

export const reasonKeyboard = (t: T, jobId: string): Keyboard => ({
  inline_keyboard: Object.entries(SKIP_REASONS).reduce<{ text: string; callback_data: string }[][]>((rows, [code, text], i) => {
    if (i % 2 === 0) rows.push([]);
    rows[rows.length - 1]!.push({ text: t(text), callback_data: `r:${code}:${jobId}` });
    return rows;
  }, []),
});

export const decisionKeyboard = (t: T, jobId: string): Keyboard => ({
  inline_keyboard: [[{ text: t("✅ Applying"), callback_data: `a:${jobId}` }, { text: t("✖️ Not for me"), callback_data: `s:${jobId}` }]],
});

/**
 * Builds and sends one person's list. Under a subscription: every morning, new since yesterday.
 * Free: on Mondays, the best five of the week, with one line about the daily one and nothing more.
 */
export async function sendDigest(sql: Sql, tg: Call, userId: string, chatId: number, t: T = translator("en"), now = new Date(), max = 7): Promise<DigestItem[]> {
  const p = await loadProfile(sql, userId);
  if (!p) return [];
  const daily = await hasAccess(sql, userId, now);
  const confirmed = new Set(p.facts.filter((f) => f.confirmed).map((f) => f.id));
  const profile = { ...p, skills: p.skills.map((s) => ({ ...s, proof: s.proof.filter((id) => confirmed.has(id)) })) };
  const items = pickDigest(profile, await openJobs(sql, { days: 30, now }), { now, shown: await shownJobIds(sql, userId), max: daily ? max : 5, freshDays: daily ? 3 : 8, prefs: learnPreferences(await decisionsFor(sql, userId)) });
  if (items.length || daily) await tg("sendMessage", { chat_id: chatId, text: digestIntro(t, items.length, daily ? "day" : "week") });
  for (const x of items) {
    await tg("sendMessage", {
      chat_id: chatId, text: digestCard(t, x), parse_mode: "HTML",
      link_preview_options: { is_disabled: true }, reply_markup: decisionKeyboard(t, x.job.id),
    });
  }
  if (!daily && items.length) await tg("sendMessage", { chat_id: chatId, text: t("The next list comes on Monday. Subscribers get one every morning: {APP_URL}/app/billing", { APP_URL: process.env.APP_URL ?? "" }), link_preview_options: { is_disabled: true } });
  await recordShown(sql, userId, items.map((x) => x.match), now);
  return items;
}

/** Runs every hour: who gets a list now, at nine in the morning where they live. Subscribers every day, everybody on Mondays. */
export async function recipientsNow(sql: Sql, now = new Date(), hour = 9): Promise<Recipient[]> {
  const on = paywall(), paid = on ? new Set((await digestRecipients(sql, "paid", now)).map((r) => r.userId)) : null;
  return (await digestRecipients(sql, undefined, now)).filter((r) => { const at = localTime(r.tz, now); return at.hour === hour && (!paid || at.monday || paid.has(r.userId)); });
}

/** Everyone linked, one at a time, staying well under Telegram's ~30 messages/second. */
export async function sendAllDigests(sql: Sql, tg: Call, recipients: Recipient[], log = (..._: unknown[]) => {}) {
  let sent = 0, failed = 0;
  for (const r of recipients) {
    try { await sendDigest(sql, tg, r.userId, r.chatId, translator(r.locale, r.country)); sent++; }
    catch (e) { failed++; log("digest fail", r.userId, String(e)); }
    await new Promise((res) => setTimeout(res, 300));
  }
  return { sent, failed };
}
