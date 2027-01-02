import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { type PayCurrency, PRICES, type T, msg } from "@air/core";
import type { Sql } from "./client.js";
import { seller } from "./mail.js";
import { type PaddleConfig, paddleFromEnv, paddleRefund, paddleRule } from "./paddle.js";

/**
 * Two ways to pay, one set of rules. WayForPay takes hryvnias for Ukraine: signatures follow
 * the official PHP SDK, HMAC-MD5 over fields joined with ";" (github.com/wayforpay/php-sdk).
 * Paddle takes dollars everywhere else and is the seller of record there, see paddle.ts.
 */
export const PLANS = {
  copilot_month: { name: msg("Software for preparing job applications, 1 month"), title: msg("Month"), months: 1 },
  months_3: { name: msg("Software for preparing job applications, 3 months"), title: msg("3 months"), months: 3 },
} as const;
export type Plan = keyof typeof PLANS;
export const isPlan = (s: unknown): s is Plan => typeof s === "string" && Object.hasOwn(PLANS, s);
/** Names of everything that can stand in the history, including plans no longer sold. */
export const planTitle = (t: T, plan: string) => t(isPlan(plan) ? PLANS[plan].title : plan === "gift" ? msg("Gifted access") : msg("Support, 30 days"));

/** Letters everyone gets without paying, for good. */
export const FREE_LETTERS = 3;
/** Full refund after the first payment, days. */
export const REFUND_DAYS = 14;
/** A renewal may fail and be repeated the next day; access does not blink meanwhile. */
const GRACE_DAYS = 3;
/** From noon, when a period turns over, to the end of that day in Kyiv: "until 31 January" includes the 31st. */
const TO_EVENING = 11 * 3_600_000;
/** The recurring payment ends by itself after a year unless the person signs up again. */
export const MAX_CHARGES = 12;
const DAY = 86_400_000;

export const PAY_URL = "https://secure.wayforpay.com/pay";
const API_URL = "https://api.wayforpay.com/api", REGULAR_URL = "https://api.wayforpay.com/regularApi";
const hmac = (parts: (string | number)[], secret: string) => createHmac("md5", secret).update(parts.join(";")).digest("hex");
const same = (want: string, got: unknown) => { const a = Buffer.from(want), b = Buffer.from(String(got ?? "")); return a.length === b.length && timingSafeEqual(a, b); };

export interface WfpConfig {
  account: string; secret: string; domain: string; serviceUrl: string; returnUrl: string;
  /** The merchant password. Only with it can we stop a recurring payment, so without it the month is sold as one payment. */
  password?: string;
}

/** The merchant from the environment, or null while payments are not connected. */
export function wfpFromEnv(env: Record<string, string | undefined> = process.env): WfpConfig | null {
  const { WFP_ACCOUNT: account, WFP_SECRET: secret, WFP_PASSWORD: password, APP_URL: app } = env;
  if (!account || !secret || !app) return null;
  return { account, secret, domain: new URL(app).hostname, serviceUrl: `${app}/api/pay/wayforpay`, returnUrl: `${app}/api/pay/return`, ...(password && { password }) };
}

export type Provider = "wayforpay" | "paddle";
/** The ways to pay that are connected right now. */
export interface Pay { wfp: WfpConfig | null; paddle: PaddleConfig | null }
export const payFromEnv = (env: Record<string, string | undefined> = process.env): Pay => ({ wfp: wfpFromEnv(env), paddle: paddleFromEnv(env) });
/** In which currencies we can sell, the best one for this country first. */
export function currenciesFor(country: string | null | undefined, pay: Pay): PayCurrency[] {
  const all: PayCurrency[] = country === "UA" ? ["UAH", "USD"] : ["USD", "UAH"];
  return all.filter((c) => (c === "UAH" ? pay.wfp : pay.paddle));
}
/** Does a month in this currency renew by itself? In hryvnias only when we are able to stop it. */
export const renewsIn = (c: PayCurrency, pay: Pay) => (c === "UAH" ? !!pay.wfp?.password : !!pay.paddle);

/** The same day n months later in Kyiv, or the last day of a shorter month: 31 January -> 28 February. */
export function addMonths(d: Date, n: number): Date {
  const [y, m, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(d).split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  // Noon in Kyiv is the same date everywhere around, in summer and in winter.
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last), 10));
}
const dmy = (d: Date) => new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

/** Creates the order row and the form fields to POST to WayForPay. */
export async function createOrder(sql: Sql, cfg: WfpConfig, userId: string, plan: Plan, o: { now?: Date; jobId?: string; email?: string; /** The plan in the words the person reads. */ name?: string; locale?: string } = {}): Promise<Record<string, string | string[]>> {
  const p = PLANS[plan], price = PRICES.UAH[plan], now = o.now ?? new Date(), renews = plan === "copilot_month" && !!cfg.password;
  const ref = `air-${now.getTime()}-${randomBytes(4).toString("hex")}`;
  const orderDate = Math.floor(now.getTime() / 1000);
  // What is left of paid access is not lost: the new period starts after it.
  const until = await accessUntil(sql, userId), from = until && until > now ? until : now;
  await sql`insert into orders (id, user_id, plan, amount, currency, job_id, renews, starts_at) values (${ref}, ${userId}, ${plan}, ${price}, 'UAH', ${o.jobId ?? null}, ${renews}, ${from})`;
  const amount = String(price);
  return {
    merchantAccount: cfg.account,
    merchantDomainName: cfg.domain,
    merchantTransactionSecureType: "AUTO",
    merchantSignature: hmac([cfg.account, cfg.domain, ref, orderDate, amount, "UAH", o.name ?? p.name, 1, amount], cfg.secret),
    orderReference: ref,
    orderDate: String(orderDate),
    amount,
    currency: "UAH",
    "productName[]": [o.name ?? p.name],
    "productPrice[]": [amount],
    "productCount[]": ["1"],
    language: o.locale === "uk" ? "UA" : "EN",
    paymentSystems: "card;googlePay;applePay",
    ...(o.email && { clientEmail: o.email }),
    ...(renews && { regularOn: "1", regularBehavior: "preset", regularMode: "monthly", regularAmount: amount, dateNext: dmy(addMonths(from, 1)), regularCount: String(MAX_CHARGES) }),
    returnUrl: `${cfg.returnUrl}${cfg.returnUrl.includes("?") ? "&" : "?"}order=${ref}`,
    serviceUrl: cfg.serviceUrl,
  };
}

export interface WfpCallback {
  merchantAccount: string; orderReference: string; amount: number | string; currency: string;
  authCode?: string; cardPan?: string; transactionStatus: string; reasonCode: number | string; merchantSignature: string;
}

export function verifyCallback(cfg: Pick<WfpConfig, "account" | "secret">, c: WfpCallback): boolean {
  return c.merchantAccount === cfg.account && same(hmac([cfg.account, c.orderReference, c.amount, c.currency, c.authCode ?? "", c.cardPan ?? "", c.transactionStatus, c.reasonCode], cfg.secret), c.merchantSignature);
}

/** News about the recurring rule itself comes to the same address with its own signature. We only acknowledge it: the nightly check reads the real state. */
export function verifyRuleNote(cfg: Pick<WfpConfig, "account" | "secret">, c: Record<string, unknown>): boolean {
  return c.merchantAccount === cfg.account && "processingDate" in c && same(hmac([cfg.account, c.orderReference, c.processingDate, c.status ?? c.transactionStatus, c.reasonCode].map((x) => String(x ?? "")), cfg.secret), c.merchantSignature);
}

/** The body WayForPay expects back, or it keeps retrying the callback. */
export function callbackAnswer(secret: string, orderReference: string, now = new Date()) {
  const time = Math.floor(now.getTime() / 1000);
  return { orderReference, status: "accept", time, signature: hmac([orderReference, "accept", time], secret) };
}

/** Renewals come as "<first order>_WFPREG-<n>". */
const RENEWAL = /^(.+?)_WFPREG-.+$/;
export type Applied = "approved" | "renewed" | "declined" | "renewal_declined" | "refunded" | "ignored";
export interface AppliedOrder { what: Applied; orderId?: string; userId?: string | null; /** False when the same callback came again. */ fresh?: boolean }

interface Paid { card?: string | null; providerId?: string | null; now: Date }
/** The first payment of an order went through: access runs to the end of the paid period. */
export async function settleFirst(tx: Sql, o: Record<string, any>, p: Paid & { /** Paddle's id of the subscription and the end of its period. */ sub?: { id: string; next: Date } }): Promise<AppliedOrder> {
  const { now } = p, id = { orderId: o.id as string, userId: o.user_id as string | null };
  if (["approved", "refunded"].includes(o.status)) return { what: "approved", ...id, fresh: false };
  const until = o.user_id ? await accessUntil(tx, o.user_id) : null, from = until && until > now ? until : now;
  const end = addMonths(from, isPlan(o.plan) ? PLANS[o.plan].months : 1);
  await tx`update orders set status = 'approved', paid_at = ${now}, starts_at = ${from}, access_until = ${new Date(+end + (o.renews ? GRACE_DAYS * DAY : 0) + TO_EVENING)}, provider_id = ${p.providerId ?? null}, card = ${p.card ?? null} where id = ${o.id}`;
  if (o.renews && o.user_id) {
    // Two payment pages open at once must not leave two rules charging the same card.
    const [live] = await tx`select id from subscriptions where user_id = ${o.user_id} and status in ('active','stopping')`;
    await tx`insert into subscriptions (id, user_id, status, next_charge_at, card, stop_asked_at, provider, provider_id) values (${o.id}, ${o.user_id}, ${live ? "stopped" : "active"}, ${p.sub?.next ?? end}, ${p.card ?? null}, ${live ? now : null}, ${o.provider}, ${p.sub?.id ?? null}) on conflict do nothing`;
    await tx`update orders set subscription_id = ${o.id} where id = ${o.id}`;
  }
  return { what: "approved", ...id, fresh: true };
}

/** A charge made by the provider for the next month. o is the order it already has, if it was declined before. */
export async function settleRenewal(tx: Sql, sub: Record<string, any>, o: Record<string, any> | undefined, p: Paid & { id: string; amount: number; currency: string; ok: boolean; next?: Date }): Promise<AppliedOrder> {
  const { now } = p, again = !!o;
  if (p.amount !== sub.amount || p.currency !== sub.currency) return { what: "ignored" };
  if (o && o.status !== "declined") return { what: "renewed", orderId: o.id, userId: sub.user_id, fresh: false };
  if (!o) [o] = await tx`insert into orders (id, user_id, plan, amount, currency, provider, subscription_id, renews, status, card) values (${p.id}, ${sub.user_id}, ${sub.plan}, ${sub.amount}, ${sub.currency}, ${sub.provider}, ${sub.id}, true, 'declined', ${p.card ?? null}) returning *`;
  if (!p.ok) {
    await tx`update subscriptions set failed_at = ${now} where id = ${sub.id}`;
    return { what: "renewal_declined", orderId: o!.id, userId: sub.user_id, fresh: !again };
  }
  const from: Date = sub.next_charge_at && Math.abs(sub.next_charge_at - +now) < 10 * DAY ? sub.next_charge_at : now, next = p.next ?? addMonths(from, 1);
  // Days bought before the subscription began are not eaten by it: the paid time goes on from where it was.
  const [last] = await tx`select max(access_until) as until from orders where subscription_id = ${sub.id} and status = 'approved'`;
  const byTime = +next + GRACE_DAYS * DAY + TO_EVENING, byLast = last?.until ? +addMonths(new Date(+last.until - GRACE_DAYS * DAY - TO_EVENING), 1) + GRACE_DAYS * DAY + TO_EVENING : 0;
  await tx`update orders set status = 'approved', paid_at = ${now}, starts_at = ${from}, access_until = ${new Date(Math.max(byTime, byLast))}, provider_id = ${p.providerId ?? null} where id = ${o!.id}`;
  await tx`update subscriptions set next_charge_at = ${next}, failed_at = null, card = coalesce(${p.card ?? null}, card) where id = ${sub.id}`;
  // They asked to stop, and the money left anyway: it goes back without being asked for.
  if (sub.status !== "active") await tx`insert into refund_requests (order_id, amount, reason) values (${o!.id}, ${sub.amount}, 'charged_after_stop') on conflict do nothing`;
  return { what: "renewed", orderId: o!.id, userId: sub.user_id, fresh: true };
}

/**
 * Applies a verified callback. Approved: paid, access runs to the end of the paid period.
 * Amount and currency must match the order. Safe to repeat.
 */
export async function applyCallback(sql: Sql, c: WfpCallback, now = new Date()): Promise<AppliedOrder> {
  return sql.begin(async (_tx): Promise<AppliedOrder> => {
    const tx = _tx as unknown as Sql;
    const first = RENEWAL.exec(c.orderReference)?.[1];
    let [o] = await tx`select * from orders where id = ${c.orderReference} for update`;
    if (first && c.transactionStatus !== "Refunded" && (!o || o.status === "declined")) {
      const [sub] = await tx`select s.*, f.plan, f.amount, f.currency from subscriptions s join orders f on f.id = s.id where s.id = ${first} for update of s`;
      if (!sub || !["Approved", "Declined"].includes(c.transactionStatus)) return { what: "ignored" };
      return settleRenewal(tx, sub, o, { id: c.orderReference, amount: Number(c.amount), currency: c.currency, ok: c.transactionStatus === "Approved", card: c.cardPan, providerId: c.authCode, now });
    }

    if (!o || c.currency !== "UAH") return { what: "ignored" };
    const id = { orderId: o.id as string, userId: o.user_id as string | null };
    if (c.transactionStatus === "Refunded") {
      if (o.status === "refunded") return { what: "refunded", ...id, fresh: false };
      await markRefunded(tx, o.id, Math.min(o.amount, Math.round(Number(c.amount)) || o.amount), now);
      return { what: "refunded", ...id, fresh: true };
    }
    if (Number(c.amount) !== o.amount) return { what: "ignored" };
    if (c.transactionStatus === "Approved") {
      return settleFirst(tx, o, { card: c.cardPan, providerId: c.authCode, now });
    }
    if (["Declined", "Expired"].includes(c.transactionStatus)) {
      const r = await tx`update orders set status = ${c.transactionStatus === "Declined" ? "declined" : "expired"} where id = ${o.id} and status = 'created'`;
      return { what: "declined", ...id, fresh: r.count > 0 };
    }
    return { what: "ignored" };
  }) as Promise<AppliedOrder>;
}

export async function accessUntil(sql: Sql, userId: string): Promise<Date | null> {
  const [r] = await sql<{ until: Date | null }[]>`select max(access_until) as until from orders where user_id = ${userId} and status = 'approved'`;
  return r?.until ?? null;
}

/** Letters are limited only when they can really be bought: PAYWALL=1, a way to pay connected, the seller named. Until then everything is open. */
export const paywall = (env: Record<string, string | undefined> = process.env) => env.PAYWALL === "1" && !!(wfpFromEnv(env) || paddleFromEnv(env)) && !!seller(env);
/** Paid features (every letter, the daily list): while payments are off, or while a paid period lasts. */
export async function hasAccess(sql: Sql, userId: string, now = new Date(), on = paywall()): Promise<boolean> {
  if (!on) return true;
  const until = await accessUntil(sql, userId);
  return !!until && until > now;
}

export interface Subscription { id: string; userId: string | null; status: "active" | "stopping" | "stopped" | "ended"; nextChargeAt: Date | null; card: string | null; failedAt: Date | null; createdAt: Date; amount: number; currency: PayCurrency; provider: Provider }
const toSub = (r: Record<string, unknown>): Subscription => ({
  id: r.id as string, userId: r.user_id as string | null, status: r.status as Subscription["status"], nextChargeAt: r.next_charge_at as Date | null,
  card: r.card as string | null, failedAt: r.failed_at as Date | null, createdAt: r.created_at as Date, amount: r.amount as number, currency: r.currency as PayCurrency, provider: r.provider as Provider,
});
/** The newest recurring payment of a person that still means something for them. */
export async function subscriptionOf(sql: Sql, userId: string): Promise<Subscription | null> {
  const [r] = await sql`select s.*, o.amount, o.currency from subscriptions s join orders o on o.id = s.id where s.user_id = ${userId} and s.status <> 'ended'
    order by (s.status in ('active','stopping')) desc, s.created_at desc limit 1`;
  return r ? toSub(r) : null;
}

export interface Access {
  /** beta: payments are not on, everything is open. */
  plan: "beta" | "paid" | "free";
  until: Date | null;
  freeLeft: number;
  sub: Subscription | null;
  /** May a new letter be written right now? */
  canWrite: boolean;
}
export async function accessOf(sql: Sql, userId: string, now = new Date(), on = paywall()): Promise<Access> {
  const [until, sub, [n]] = await Promise.all([accessUntil(sql, userId), subscriptionOf(sql, userId), sql<{ n: number }[]>`select count(*)::int as n from drafts where user_id = ${userId} and free`]);
  const paid = !!until && until > now, freeLeft = Math.max(0, FREE_LETTERS - n!.n);
  return { plan: paid ? "paid" : on ? "free" : "beta", until: paid ? until : null, freeLeft, sub, canWrite: paid || !on || freeLeft > 0 };
}

// ---- Recurring payments: the provider does the charging, we only start, stop and check. ----

export type RuleCommand = "STATUS" | "SUSPEND" | "RESUME" | "REMOVE";
export interface RuleAnswer { ok: boolean; code: number; status?: string; next?: Date }
export type Post = (url: string, body: unknown) => Promise<Record<string, unknown>>;
const post: Post = async (url, body) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  return (await r.json()) as Record<string, unknown>;
};
const fromDmy = (v: unknown): Date | undefined => {
  if (typeof v === "number" || /^\d{9,11}$/.test(String(v))) return new Date(Number(v) * 1000);
  const m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(String(v ?? ""));
  return m ? new Date(Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!, 10)) : undefined;
};

export async function rule(cfg: WfpConfig, command: RuleCommand, id: string, send: Post = post): Promise<RuleAnswer> {
  const r = await send(REGULAR_URL, { requestType: command, merchantAccount: cfg.account, merchantPassword: cfg.password, orderReference: id });
  const code = Number(r.reasonCode);
  // Already finished or never existed: nothing will be charged, which is all a stop asks for.
  const gone = [4102, 4106, 4107].includes(code);
  return { ok: code === 4100 || (gone && (command === "SUSPEND" || command === "REMOVE")), code, status: gone ? "Removed" : (r.status as string | undefined), next: fromDmy(r.nextPaymentDate) };
}

/** The same four commands for whichever provider charges the card. */
async function command(pay: Pay, s: Record<string, unknown>, what: RuleCommand, send?: Post): Promise<RuleAnswer> {
  if (s.provider === "paddle") { if (!pay.paddle) throw new Error("Paddle is not connected"); return paddleRule(pay.paddle, what, s.provider_id as string); }
  if (!pay.wfp?.password) throw new Error("WayForPay renewals are not connected");
  return rule(pay.wfp, what, s.id as string, send);
}

/** After a stop, access ends with the paid period; with a renewal ahead there are a few days in hand. */
const setGrace = (sql: Sql, id: string, on: boolean) => sql`update orders o set access_until = s.next_charge_at + make_interval(days => ${on ? GRACE_DAYS : 0}, hours => 11)
  from subscriptions s where s.id = ${id} and o.subscription_id = s.id and o.status = 'approved'
    and o.access_until = (select max(access_until) from orders x where x.subscription_id = s.id and x.status = 'approved')`;

/**
 * One tap. The wish is written down first: if the provider does not answer, the worker keeps trying,
 * and money taken in between is returned. "stopped" is only said once it is confirmed.
 */
export async function stopSubscription(sql: Sql, pay: Pay, userId: string, o: { now?: Date; send?: Post } = {}): Promise<"stopped" | "stopping" | "none"> {
  const [s] = await sql`update subscriptions set status = 'stopping', stop_asked_at = coalesce(stop_asked_at, ${o.now ?? new Date()}) where user_id = ${userId} and status in ('active','stopping') returning *`;
  return s ? finishStop(sql, pay, s, o.send) : "none";
}
async function finishStop(sql: Sql, pay: Pay, s: Record<string, unknown>, send?: Post): Promise<"stopped" | "stopping"> {
  let ok = false;
  try { ok = (await command(pay, s, "SUSPEND", send)).ok; } catch { /* the worker repeats it */ }
  if (!ok) return "stopping";
  await sql`update subscriptions set status = 'stopped' where id = ${s.id as string} and status = 'stopping'`;
  await setGrace(sql, s.id as string, false);
  return "stopped";
}

/** Turns a stopped renewal back on while its paid period lasts. */
export async function resumeSubscription(sql: Sql, pay: Pay, userId: string, o: { now?: Date; send?: Post } = {}): Promise<boolean> {
  const [s] = await sql`select * from subscriptions where user_id = ${userId} and status = 'stopped' and next_charge_at > ${new Date(+(o.now ?? new Date()) + DAY)} order by created_at desc limit 1`;
  if (!s) return false;
  try { if (!(await command(pay, s, "RESUME", o.send)).ok) return false; } catch { return false; }
  await sql`update subscriptions set status = 'active', stop_asked_at = null where id = ${s.id}`;
  await setGrace(sql, s.id as string, true);
  return true;
}

/** Before an account goes: the rule must not go on charging a card nobody can see any more. */
export const stopForDeletion = (sql: Sql, pay: Pay, userId: string, send?: Post) => stopSubscription(sql, pay, userId, { send });

/** Hourly: repeat stops that were not confirmed, close finished rules, and compare our dates with theirs. */
export async function checkSubscriptions(sql: Sql, pay: Pay, o: { now?: Date; send?: Post; log?: (...a: unknown[]) => void } = {}): Promise<{ stopped: string[]; ended: number; checked: number }> {
  const now = o.now ?? new Date(), out = { stopped: [] as string[], ended: 0, checked: 0 };
  for (const s of await sql`select * from subscriptions where status = 'stopping'`) if ((await finishStop(sql, pay, s, o.send)) === "stopped") out.stopped.push(s.id as string);
  for (const s of await sql`select * from subscriptions where status = 'stopped' and next_charge_at < ${new Date(+now + DAY)}`) {
    try { if (!(await command(pay, s, "REMOVE", o.send)).ok) continue; } catch { continue; }
    await sql`update subscriptions set status = 'ended' where id = ${s.id}`; out.ended++;
  }
  for (const s of await sql`select * from subscriptions where status = 'active' and (checked_at is null or checked_at < ${new Date(+now - 20 * 3_600_000)}) limit 200`) {
    try {
      const r = await command(pay, s, "STATUS", o.send);
      out.checked++;
      // Stopped on the provider's own site, or all charges done: our page must not promise another one.
      if (["Removed", "Completed", "Suspended"].includes(r.status ?? "")) { await sql`update subscriptions set status = ${r.status === "Suspended" ? "stopped" : "ended"}, checked_at = ${now} where id = ${s.id}`; await setGrace(sql, s.id as string, false); }
      else await sql`update subscriptions set checked_at = ${now}, next_charge_at = ${r.next && r.next > now ? r.next : s.next_charge_at} where id = ${s.id}`;
    } catch (e) { o.log?.("subscription check", s.id, String(e)); }
  }
  return out;
}

// ---- Refunds: the person asks with one button, somebody in the admin panel sends the money. ----

export type RefundReason = "first_14_days" | "found_job" | "charged_after_stop" | "guarantee" | "other";
/** What can be returned for a payment right now, and why. Null when nothing. */
export function refundable(o: { plan: string; amount: number; currency: PayCurrency; status: string; paidAt: Date | null; first: boolean }, now = new Date()): { amount: number; reason: RefundReason } | null {
  if (o.status !== "approved" || !o.paidAt || !o.amount || !isPlan(o.plan)) return null;
  if (o.first && +now - +o.paidAt <= REFUND_DAYS * DAY) return { amount: o.amount, reason: "first_14_days" };
  if (o.plan !== "months_3") return null;
  // Three months cost no more than the months that were used: each one started counts at the monthly price.
  let used = 1;
  while (used < 3 && now >= addMonths(o.paidAt, used)) used++;
  const left = o.amount - used * PRICES[o.currency].copilot_month;
  return left > 0 ? { amount: left, reason: "found_job" } : null;
}

export async function askRefund(sql: Sql, userId: string, orderId: string, now = new Date()): Promise<{ amount: number; reason: RefundReason } | null> {
  const [o] = await sql`select o.*, not exists (select 1 from orders e where e.user_id = o.user_id and e.amount > 0 and e.paid_at < o.paid_at and e.status in ('approved','refunded')) as first
    from orders o where o.id = ${orderId} and o.user_id = ${userId}`;
  const r = o && refundable({ plan: o.plan, amount: o.amount, currency: o.currency, status: o.status, paidAt: o.paid_at, first: o.first }, now);
  if (!r) return null;
  await sql`insert into refund_requests (order_id, amount, reason) values (${orderId}, ${r.amount}, ${r.reason}) on conflict do nothing`;
  return r;
}

export interface RefundRow { id: number; orderId: string; email: string | null; userId: string | null; plan: string; paid: number; amount: number; currency: PayCurrency; provider: Provider; reason: RefundReason; paidAt: Date | null; at: Date; /** Sent to Paddle, which has yet to agree. */ sentAt: Date | null; doneAt: Date | null }
export async function refundRequests(sql: Sql, o: { userId?: string; open?: boolean } = {}): Promise<RefundRow[]> {
  const rows = await sql`select r.*, o.plan, o.amount as paid, o.paid_at, o.currency, o.provider, o.user_id, u.email from refund_requests r join orders o on o.id = r.order_id left join auth.users u on u.id = o.user_id
    where ${o.userId ? sql`o.user_id = ${o.userId}` : sql`true`} and ${o.open ? sql`r.done_at is null` : sql`true`} order by r.created_at desc limit 100`;
  return rows.map((r) => ({ id: Number(r.id), orderId: r.order_id, email: r.email, userId: r.user_id, plan: r.plan, paid: r.paid, amount: r.amount, currency: r.currency, provider: r.provider, reason: r.reason, paidAt: r.paid_at, at: r.created_at, sentAt: r.sent_at, doneAt: r.done_at }));
}

/** Money has left for the card: access ends with it, and the request is closed. */
export async function markRefunded(sql: Sql, orderId: string, amount: number, now: Date): Promise<void> {
  await sql`update orders set status = 'refunded', access_until = least(access_until, ${now}), refunded = ${amount}, refunded_at = ${now} where id = ${orderId}`;
  await sql`update refund_requests set done_at = ${now} where order_id = ${orderId} and done_at is null`;
}

/** Sends the money back the way it came. Access ends, and a renewal is stopped with it. Paddle looks at a refund first: then it is "sent" until Paddle says yes. */
export async function payRefund(sql: Sql, pay: Pay, requestId: number, o: { now?: Date; send?: Post } = {}): Promise<{ ok: boolean; note?: string; userId?: string | null; amount?: number; currency?: PayCurrency; sent?: boolean }> {
  const now = o.now ?? new Date();
  const [r] = await sql`select r.*, o.user_id, o.subscription_id, o.currency, o.provider, o.provider_id, o.amount as paid from refund_requests r join orders o on o.id = r.order_id where r.id = ${requestId} and r.done_at is null and r.sent_at is null`;
  if (!r) return { ok: false, note: msg("This request is already closed") };
  const who = { userId: r.user_id as string | null, amount: r.amount as number, currency: r.currency as PayCurrency };
  let waits = false;
  if (r.provider === "paddle") {
    if (!pay.paddle) return { ok: false, note: msg("The payment provider did not answer") };
    const a = await paddleRefund(pay.paddle, r.provider_id, r.amount < r.paid ? r.amount : null);
    if (!a.ok) return { ok: false, note: a.note ?? msg("The payment provider did not answer") };
    waits = a.status === "pending_approval";
  } else {
    const cfg = pay.wfp;
    if (!cfg) return { ok: false, note: msg("The payment provider did not answer") };
    const amount = String(r.amount);
    let a: Record<string, unknown>;
    try {
      a = await (o.send ?? post)(API_URL, { transactionType: "REFUND", merchantAccount: cfg.account, orderReference: r.order_id, amount, currency: "UAH", comment: "Refund", merchantSignature: hmac([cfg.account, r.order_id, amount, "UAH"], cfg.secret), apiVersion: 1 });
    } catch { return { ok: false, note: msg("The payment provider did not answer") }; }
    if (!["Refunded", "Voided", "RefundInProcessing"].includes(String(a.transactionStatus))) return { ok: false, note: String(a.reason ?? a.transactionStatus ?? msg("declined")) };
  }
  if (r.subscription_id && r.user_id && r.reason !== "charged_after_stop") await stopSubscription(sql, pay, r.user_id, o);
  if (waits) { await sql`update refund_requests set sent_at = ${now} where id = ${requestId}`; return { ok: true, sent: true, ...who }; }
  await markRefunded(sql, r.order_id, r.amount, now);
  return { ok: true, ...who };
}

/** Paddle returns money to a card only this long after the payment. */
export const PADDLE_REFUND_DAYS = 120;
export const tooOldForPaddle = (r: Pick<RefundRow, "provider" | "paidAt">, now = new Date()) => r.provider === "paddle" && !!r.paidAt && +now - +r.paidAt > (PADDLE_REFUND_DAYS - 1) * DAY;
/** The owner sent the money by a transfer, because the payment is too old to be returned the way it came. */
export async function refundedByHand(sql: Sql, requestId: number, now = new Date()): Promise<{ ok: boolean; userId?: string | null; amount?: number; currency?: PayCurrency }> {
  const [r] = await sql`select r.amount, r.order_id, o.user_id, o.currency from refund_requests r join orders o on o.id = r.order_id where r.id = ${requestId} and r.done_at is null and r.sent_at is null`;
  if (!r) return { ok: false };
  await markRefunded(sql, r.order_id, r.amount, now);
  return { ok: true, userId: r.user_id, amount: r.amount, currency: r.currency };
}

/** Renewals to warn about: three days ahead, once per charge. */
export async function dueRenewals(sql: Sql, now = new Date()): Promise<{ id: string; userId: string; email: string; amount: number; currency: PayCurrency; at: Date; card: string | null; chatId: number | null }[]> {
  const rows = await sql`select s.id, s.user_id, s.next_charge_at, s.card, o.amount, o.currency, u.email, p.telegram_chat_id from subscriptions s join orders o on o.id = s.id join auth.users u on u.id = s.user_id join profiles p on p.user_id = s.user_id
    where s.status = 'active' and s.next_charge_at between ${now} and ${new Date(+now + 3.5 * DAY)} and s.reminded_for is distinct from s.next_charge_at`;
  return rows.map((r) => ({ id: r.id, userId: r.user_id, email: r.email, amount: r.amount, currency: r.currency, at: r.next_charge_at, card: r.card, chatId: r.telegram_chat_id == null ? null : Number(r.telegram_chat_id) }));
}
export const markReminded = (sql: Sql, id: string, at: Date) => sql`update subscriptions set reminded_for = ${at} where id = ${id}`;

/** One-off periods that end within a week, for a note that nothing will be charged. */
export async function endingSoon(sql: Sql, now = new Date()): Promise<{ orderId: string; userId: string; email: string; until: Date }[]> {
  const rows = await sql`select o.id, o.user_id, u.email, o.access_until from orders o join auth.users u on u.id = o.user_id
    where o.status = 'approved' and o.plan <> 'gift' and not o.renews and o.access_until between ${now} and ${new Date(+now + 7 * DAY)}
      and not exists (select 1 from orders x where x.user_id = o.user_id and x.status = 'approved' and x.access_until > o.access_until)`;
  return rows.map((r) => ({ orderId: r.id, userId: r.user_id, email: r.email, until: r.access_until }));
}
