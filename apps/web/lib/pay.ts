import "server-only";
import { cache } from "react";
import { type Access, PLANS, type Seller, type WfpConfig, accessOf, accessUntil, addMonths, paywall, seller, wfpFromEnv } from "@air/db";
import { sql } from "./db";
import { longDay } from "./ui";

export const wfpConfig = (): WfpConfig | null => wfpFromEnv();

export interface Offer { /** Can somebody pay right now? */ open: boolean; /** The month renews itself, or is a single payment. */ renews: boolean; /** Letters beyond the free ones need a subscription. */ paywall: boolean; bot: boolean }
/** What we may promise on every page that mentions money. Nothing is sold until the seller is named. */
export function offer(): Offer {
  const cfg = wfpConfig();
  return { open: !!cfg && !!seller(), renews: !!cfg?.password, paywall: paywall(), bot: !!process.env.TELEGRAM_BOT_USERNAME && !!process.env.TELEGRAM_LINK_SECRET };
}

/** The date that was paid for. A renewal keeps a few spare days for the bank, which nobody was promised. */
export function paidUntil(a: Access): string | null {
  const next = a.sub && a.sub.status !== "stopped" ? a.sub.nextChargeAt : null;
  return a.until && longDay(next && next < a.until ? next : a.until);
}

export const myAccess = cache((userId: string) => accessOf(sql, userId));

/** Everything the payment sheet says before the bank: dates, amounts and who sells. */
export interface PayInfo { renews: boolean; /** The first payment can be returned in full. */ first: boolean; until: Record<keyof typeof PLANS, string>; next: string; seller: Pick<Seller, "name" | "code"> }
export async function payInfo(userId: string): Promise<PayInfo | null> {
  const o = offer(), s = seller();
  if (!o.open || !s) return null;
  const now = new Date(), [until, [paid]] = await Promise.all([accessUntil(sql, userId), sql`select 1 from orders where user_id = ${userId} and amount_uah > 0 and paid_at is not null limit 1`]);
  const from = until && until > now ? until : now, month = addMonths(from, 1);
  return { renews: o.renews, first: !paid, until: { copilot_month: longDay(month), months_3: longDay(addMonths(from, 3)) }, next: longDay(month), seller: { name: s.name, code: s.code } };
}
