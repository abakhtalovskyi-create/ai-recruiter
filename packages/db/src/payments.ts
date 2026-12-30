import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Sql } from "./client.js";

/**
 * WayForPay (Ukrainian acquirer, UAH). Signatures follow the official PHP SDK:
 * HMAC-MD5 over fields joined with ";" (github.com/wayforpay/php-sdk).
 */
export const PLANS = {
  sprint30: { name: "Супровід пошуку роботи, 30 днів", uah: 999, days: 30 },
  copilot_month: { name: "AI-рекрутер, місяць", uah: 399, days: 30 },
} as const;
export type Plan = keyof typeof PLANS;
/** What people can buy now. sprint30 gives nothing copilot_month does not, so it stays off sale until it does. */
export const ON_SALE: Plan[] = ["copilot_month"];

export const PAY_URL = "https://secure.wayforpay.com/pay";
const hmac = (parts: (string | number)[], secret: string) => createHmac("md5", secret).update(parts.join(";")).digest("hex");

export interface WfpConfig { account: string; secret: string; domain: string; serviceUrl: string; returnUrl: string }

/** Creates the order row and the form fields to POST to WayForPay. */
export async function createOrder(sql: Sql, cfg: WfpConfig, userId: string, plan: Plan, now = new Date()): Promise<Record<string, string | string[]>> {
  const p = PLANS[plan];
  const ref = `air-${now.getTime()}-${randomBytes(4).toString("hex")}`;
  const orderDate = Math.floor(now.getTime() / 1000);
  await sql`insert into orders (id, user_id, plan, amount_uah) values (${ref}, ${userId}, ${plan}, ${p.uah})`;
  const amount = String(p.uah);
  return {
    merchantAccount: cfg.account,
    merchantDomainName: cfg.domain,
    merchantTransactionSecureType: "AUTO",
    merchantSignature: hmac([cfg.account, cfg.domain, ref, orderDate, amount, "UAH", p.name, 1, amount], cfg.secret),
    orderReference: ref,
    orderDate: String(orderDate),
    amount,
    currency: "UAH",
    "productName[]": [p.name],
    "productPrice[]": [amount],
    "productCount[]": ["1"],
    language: "UA",
    returnUrl: cfg.returnUrl,
    serviceUrl: cfg.serviceUrl,
  };
}

export interface WfpCallback {
  merchantAccount: string; orderReference: string; amount: number | string; currency: string;
  authCode?: string; cardPan?: string; transactionStatus: string; reasonCode: number | string; merchantSignature: string;
}

export function verifyCallback(cfg: Pick<WfpConfig, "account" | "secret">, c: WfpCallback): boolean {
  const want = hmac([cfg.account, c.orderReference, c.amount, c.currency, c.authCode ?? "", c.cardPan ?? "", c.transactionStatus, c.reasonCode], cfg.secret);
  const a = Buffer.from(want), b = Buffer.from(String(c.merchantSignature ?? ""));
  return c.merchantAccount === cfg.account && a.length === b.length && timingSafeEqual(a, b);
}

/** The body WayForPay expects back, or it keeps retrying the callback. */
export function callbackAnswer(secret: string, orderReference: string, now = new Date()) {
  const time = Math.floor(now.getTime() / 1000);
  return { orderReference, status: "accept", time, signature: hmac([orderReference, "accept", time], secret) };
}

/**
 * Applies a verified callback. Approved: paid, access extended from the later of now
 * or current access. Amount and currency must match the order. Idempotent.
 */
export async function applyCallback(sql: Sql, c: WfpCallback, now = new Date()): Promise<"approved" | "declined" | "ignored"> {
  const [o] = await sql`select * from orders where id = ${c.orderReference}`;
  if (!o || Number(c.amount) !== o.amount_uah || c.currency !== "UAH") return "ignored";
  if (c.transactionStatus === "Approved") {
    if (o.status === "approved") return "approved";
    const [cur] = await sql<{ until: Date | null }[]>`select max(access_until) as until from orders where user_id = ${o.user_id} and status = 'approved'`;
    const from = cur?.until && cur.until > now ? cur.until : now;
    const until = new Date(from.getTime() + PLANS[o.plan as Plan].days * 86_400_000);
    await sql`update orders set status = 'approved', paid_at = ${now}, access_until = ${until}, provider_id = ${c.authCode ?? null} where id = ${o.id}`;
    return "approved";
  }
  if (["Declined", "Expired"].includes(c.transactionStatus)) {
    await sql`update orders set status = ${c.transactionStatus === "Declined" ? "declined" : "expired"} where id = ${o.id} and status = 'created'`;
    return "declined";
  }
  if (c.transactionStatus === "Refunded") {
    await sql`update orders set status = 'refunded', access_until = ${now} where id = ${o.id}`;
    return "declined";
  }
  return "ignored";
}

export async function accessUntil(sql: Sql, userId: string): Promise<Date | null> {
  const [r] = await sql<{ until: Date | null }[]>`select max(access_until) as until from orders where user_id = ${userId} and status = 'approved'`;
  return r?.until ?? null;
}

export const TRIAL_DAYS = 14;

/**
 * Paid features (daily digest, drafts) are open while PAYWALL is off (beta), during
 * the 14-day trial from sign-up, or while a paid order lasts.
 */
export async function hasAccess(sql: Sql, userId: string, now = new Date(), paywall = process.env.PAYWALL === "1"): Promise<boolean> {
  if (!paywall) return true;
  const [p] = await sql<{ created_at: Date }[]>`select created_at from profiles where user_id = ${userId}`;
  if (p && now.getTime() - p.created_at.getTime() < TRIAL_DAYS * 86_400_000) return true;
  const until = await accessUntil(sql, userId);
  return !!until && until > now;
}
