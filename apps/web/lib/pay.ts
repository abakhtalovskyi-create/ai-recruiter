import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { type PayCurrency, isPayCurrency, priceText } from "@air/core";
import { type Access, PLANS, type Pay, type Seller, accessOf, accessUntil, addMonths, currenciesFor, payFromEnv, paywall, promisedIn, renewsIn, seller, sellerIn } from "@air/db";
import { sql } from "./db";
import { getT, here } from "./i18n";
import type { W } from "./t";
import { longDay } from "./ui";

export const payConfig = (): Pay => payFromEnv();
/** The currency picked with the switch next to a price. */
export const CURRENCY = "air_currency";
export const PROVIDER: Record<PayCurrency, string> = { UAH: "WayForPay", USD: "Paddle" };

export interface Offer {
  /** Can somebody pay right now? */ open: boolean; /** The month renews itself, or is a single payment. */ renews: boolean;
  /** Letters beyond the free ones need a subscription. */ paywall: boolean; bot: boolean;
  c: PayCurrency; /** More than one when the reader may choose. */ choice: PayCurrency[]; /** Written for the reader: "$19". */ month: string; quarter: string; perMonth: string; provider: string;
}
/** What we may promise on every page that mentions money. Nothing is sold until the seller is named. */
export const offer = cache(async (): Promise<Offer> => {
  const pay = payConfig(), [t, { country }, jar] = await Promise.all([getT(), here(), cookies()]), picked = jar.get(CURRENCY)?.value;
  const ready = currenciesFor(country, pay), home: PayCurrency = country === "UA" ? "UAH" : "USD";
  // Until a payment service is connected the pages still name the price this reader would pay.
  const choice = ready.length ? ready : [home], c = isPayCurrency(picked) && choice.includes(picked) ? picked : choice[0]!;
  return {
    open: ready.length > 0 && !!seller(), renews: ready.length ? renewsIn(c, pay) : true, paywall: paywall(), bot: !!process.env.TELEGRAM_BOT_USERNAME && !!process.env.TELEGRAM_LINK_SECRET,
    c, choice, ...priceText(t, c), provider: PROVIDER[c],
  };
});

/** May this reader be promised a job by a date, with the money back otherwise? Off until the owner turns it on. */
export const promised = cache(async (): Promise<boolean> => promisedIn((await here()).country) && (await offer()).open);

/** The date that was paid for. A renewal keeps a few spare days for the bank, which nobody was promised. */
export function paidUntil(t: W, a: Access): string | null {
  const next = a.sub && a.sub.status !== "stopped" ? a.sub.nextChargeAt : null;
  return a.until && longDay(t, next && next < a.until ? next : a.until);
}

export const myAccess = cache((userId: string) => accessOf(sql, userId));

/** Everything the payment sheet says before the bank: dates, amounts and who sells. */
export interface PayInfo extends Pick<Offer, "renews" | "c" | "choice" | "month" | "quarter" | "perMonth" | "provider"> { /** The first payment can be returned in full. */ first: boolean; until: Record<keyof typeof PLANS, string>; next: string; seller: Pick<Seller, "name" | "code"> }
export async function payInfo(userId: string): Promise<PayInfo | null> {
  const [t, o] = await Promise.all([getT(), offer()]), s = sellerIn(t.locale);
  if (!o.open || !s) return null;
  const now = new Date(), [until, [paid]] = await Promise.all([accessUntil(sql, userId), sql`select 1 from orders where user_id = ${userId} and amount > 0 and paid_at is not null limit 1`]);
  const from = until && until > now ? until : now, month = addMonths(from, 1), { renews, c, choice, quarter, perMonth, provider } = o;
  return { renews, c, choice, month: o.month, quarter, perMonth, provider, first: !paid, until: { copilot_month: longDay(t, month), months_3: longDay(t, addMonths(from, 3)) }, next: longDay(t, month), seller: { name: s.name, code: s.code } };
}
