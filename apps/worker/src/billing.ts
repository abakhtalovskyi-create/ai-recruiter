import type { Call } from "@air/bot";
import { money } from "@air/core";
import { type Sql, dueRenewals, endingSoon, letters, localTime, longDate, mailOn, markReminded, queueMail, seller, voiceOf } from "@air/db";

/** Hourly, and only in the daytime of the person: a charge is announced three days ahead, and a period without renewal a week before it ends. */
export async function subscriptionNews(sql: Sql, o: { tg?: Call; now?: Date; log?: (...a: unknown[]) => void } = {}): Promise<{ renewals: number; ending: number }> {
  const now = o.now ?? new Date(), app = process.env.APP_URL ?? "", out = { renewals: 0, ending: 0 };
  const awake = (tz: string) => { const { hour } = localTime(tz, now); return hour >= 9 && hour <= 20; };
  for (const r of await dueRenewals(sql, now)) {
    const v = await voiceOf(sql, r.userId), { t } = v;
    if (!awake(v.tz)) continue;
    const since = new Date(+r.at - 31 * 86_400_000);
    const [n] = await sql<{ letters: number; answers: number }[]>`select (select count(*)::int from drafts where user_id = ${r.userId} and created_at > ${since}) as letters,
      (select count(*)::int from applications where user_id = ${r.userId} and status in ('screen','interview','final','offer','rejected') and status_changed_at > ${since}) as answers`;
    let told = false;
    if (mailOn()) { await queueMail(sql, { userId: r.userId, to: r.email, kind: "renewal_soon", onceKey: `soon:${r.id}:${r.at.toISOString().slice(0, 10)}`, ...letters.renewalSoon(v, { app, amount: r.amount, currency: r.currency, at: r.at, card: r.card, ...n!, seller: seller() }) }); told = true; }
    if (o.tg && r.chatId) {
      try { await o.tg("sendMessage", { chat_id: r.chatId, text: t("Your subscription renews on {at}, {amount}. If you don’t need it, turn it off with one tap: {app}/app/billing", { at: longDate(v, r.at, false), amount: money(r.amount, r.currency, t.tag), app }) }); told = true; }
      catch (e) { o.log?.("renewal note failed", r.id, String(e)); }
    }
    // Nobody was told: try again next hour rather than charge in silence.
    if (told) { await markReminded(sql, r.id, r.at); out.renewals++; }
  }
  if (mailOn()) for (const e of await endingSoon(sql, now)) {
    const v = await voiceOf(sql, e.userId);
    if (!awake(v.tz)) continue;
    await queueMail(sql, { userId: e.userId, to: e.email, kind: "ending_soon", onceKey: `ending:${e.orderId}`, ...letters.endingSoon(v, { app, until: e.until, seller: seller() }) });
    out.ending++;
  }
  return out;
}
