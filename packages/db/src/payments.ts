import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Sql } from "./client.js";
import { seller } from "./mail.js";

/**
 * WayForPay (Ukrainian acquirer, UAH). Signatures follow the official PHP SDK:
 * HMAC-MD5 over fields joined with ";" (github.com/wayforpay/php-sdk).
 */
export const PLANS = {
  copilot_month: { name: "Програма для підготовки відгуків, місяць", title: "Місяць", uah: 399, months: 1 },
  months_3: { name: "Програма для підготовки відгуків, 3 місяці", title: "3 місяці", uah: 899, months: 3 },
} as const;
export type Plan = keyof typeof PLANS;
export const isPlan = (s: unknown): s is Plan => typeof s === "string" && Object.hasOwn(PLANS, s);
/** Names of everything that can stand in the history, including plans no longer sold. */
export const planTitle = (plan: string) => (isPlan(plan) ? PLANS[plan].title : plan === "gift" ? "Подарований доступ" : "Супровід, 30 днів");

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

/** The same day n months later in Kyiv, or the last day of a shorter month: 31 January -> 28 February. */
export function addMonths(d: Date, n: number): Date {
  const [y, m, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(d).split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  // Noon in Kyiv is the same date everywhere around, in summer and in winter.
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last), 10));
}
const dmy = (d: Date) => new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

/** Creates the order row and the form fields to POST to WayForPay. */
export async function createOrder(sql: Sql, cfg: WfpConfig, userId: string, plan: Plan, o: { now?: Date; jobId?: string; email?: string } = {}): Promise<Record<string, string | string[]>> {
  const p = PLANS[plan], now = o.now ?? new Date(), renews = plan === "copilot_month" && !!cfg.password;
  const ref = `air-${now.getTime()}-${randomBytes(4).toString("hex")}`;
  const orderDate = Math.floor(now.getTime() / 1000);
  // What is left of paid access is not lost: the new period starts after it.
  const until = await accessUntil(sql, userId), from = until && until > now ? until : now;
  await sql`insert into orders (id, user_id, plan, amount_uah, job_id, renews, starts_at) values (${ref}, ${userId}, ${plan}, ${p.uah}, ${o.jobId ?? null}, ${renews}, ${from})`;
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

/**
 * Applies a verified callback. Approved: paid, access runs to the end of the paid period.
 * Amount and currency must match the order. Safe to repeat.
 */
export async function applyCallback(sql: Sql, c: WfpCallback, now = new Date()): Promise<AppliedOrder> {
  return sql.begin(async (_tx): Promise<AppliedOrder> => {
    const tx = _tx as unknown as Sql;
    const first = RENEWAL.exec(c.orderReference)?.[1];
    let [o] = await tx`select * from orders where id = ${c.orderReference} for update`;
    const renewal = !!first && c.transactionStatus !== "Refunded" && (!o || o.status === "declined");
    if (renewal) {
      const [sub] = await tx`select s.*, f.plan, f.amount_uah from subscriptions s join orders f on f.id = s.id where s.id = ${first} for update of s`;
      if (!sub || Number(c.amount) !== sub.amount_uah || c.currency !== "UAH") return { what: "ignored" };
      const ok = c.transactionStatus === "Approved";
      if (!ok && c.transactionStatus !== "Declined") return { what: "ignored" };
      const again = !!o;
      if (!o) [o] = await tx`insert into orders (id, user_id, plan, amount_uah, subscription_id, renews, status, card) values (${c.orderReference}, ${sub.user_id}, ${sub.plan}, ${sub.amount_uah}, ${sub.id}, true, 'declined', ${c.cardPan ?? null}) returning *`;
      if (!ok) {
        await tx`update subscriptions set failed_at = ${now} where id = ${sub.id}`;
        return { what: "renewal_declined", orderId: o!.id, userId: sub.user_id, fresh: !again };
      }
      const from: Date = sub.next_charge_at && Math.abs(sub.next_charge_at - +now) < 10 * DAY ? sub.next_charge_at : now, next = addMonths(from, 1);
      await tx`update orders set status = 'approved', paid_at = ${now}, starts_at = ${from}, access_until = ${new Date(+next + GRACE_DAYS * DAY + TO_EVENING)}, provider_id = ${c.authCode ?? null} where id = ${o!.id}`;
      await tx`update subscriptions set next_charge_at = ${next}, failed_at = null, card = coalesce(${c.cardPan ?? null}, card) where id = ${sub.id}`;
      // They asked to stop, and the money left anyway: it goes back without being asked for.
      if (sub.status !== "active") await tx`insert into refund_requests (order_id, amount_uah, reason) values (${o!.id}, ${sub.amount_uah}, 'charged_after_stop') on conflict do nothing`;
      return { what: "renewed", orderId: o!.id, userId: sub.user_id, fresh: true };
    }

    if (!o || c.currency !== "UAH") return { what: "ignored" };
    const id = { orderId: o.id as string, userId: o.user_id as string | null };
    if (c.transactionStatus === "Refunded") {
      if (o.status === "refunded") return { what: "refunded", ...id, fresh: false };
      const amount = Math.min(o.amount_uah, Math.round(Number(c.amount)) || o.amount_uah);
      await tx`update orders set status = 'refunded', access_until = least(access_until, ${now}), refund_uah = ${amount}, refunded_at = ${now} where id = ${o.id}`;
      await tx`update refund_requests set done_at = ${now} where order_id = ${o.id} and done_at is null`;
      return { what: "refunded", ...id, fresh: true };
    }
    if (Number(c.amount) !== o.amount_uah) return { what: "ignored" };
    if (c.transactionStatus === "Approved") {
      if (["approved", "refunded"].includes(o.status)) return { what: "approved", ...id, fresh: false };
      const until = o.user_id ? await accessUntil(tx, o.user_id) : null, from = until && until > now ? until : now;
      const end = addMonths(from, isPlan(o.plan) ? PLANS[o.plan].months : 1);
      await tx`update orders set status = 'approved', paid_at = ${now}, starts_at = ${from}, access_until = ${new Date(+end + (o.renews ? GRACE_DAYS * DAY : 0) + TO_EVENING)}, provider_id = ${c.authCode ?? null}, card = ${c.cardPan ?? null} where id = ${o.id}`;
      if (o.renews && o.user_id) {
        // Two payment pages open at once must not leave two rules charging the same card.
        const [live] = await tx`select id from subscriptions where user_id = ${o.user_id} and status in ('active','stopping')`;
        await tx`insert into subscriptions (id, user_id, status, next_charge_at, card, stop_asked_at) values (${o.id}, ${o.user_id}, ${live ? "stopped" : "active"}, ${end}, ${c.cardPan ?? null}, ${live ? now : null}) on conflict do nothing`;
        await tx`update orders set subscription_id = ${o.id} where id = ${o.id}`;
      }
      return { what: "approved", ...id, fresh: true };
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

/** Letters are limited only when they can really be bought: PAYWALL=1, the bank connected, the seller named. Until then everything is open. */
export const paywall = (env: Record<string, string | undefined> = process.env) => env.PAYWALL === "1" && !!wfpFromEnv(env) && !!seller(env);
/** Paid features (every letter, the daily list): while payments are off, or while a paid period lasts. */
export async function hasAccess(sql: Sql, userId: string, now = new Date(), on = paywall()): Promise<boolean> {
  if (!on) return true;
  const until = await accessUntil(sql, userId);
  return !!until && until > now;
}

export interface Subscription { id: string; userId: string | null; status: "active" | "stopping" | "stopped" | "ended"; nextChargeAt: Date | null; card: string | null; failedAt: Date | null; createdAt: Date; amount: number }
const toSub = (r: Record<string, unknown>): Subscription => ({
  id: r.id as string, userId: r.user_id as string | null, status: r.status as Subscription["status"], nextChargeAt: r.next_charge_at as Date | null,
  card: r.card as string | null, failedAt: r.failed_at as Date | null, createdAt: r.created_at as Date, amount: r.amount_uah as number,
});
/** The newest recurring payment of a person that still means something for them. */
export async function subscriptionOf(sql: Sql, userId: string): Promise<Subscription | null> {
  const [r] = await sql`select s.*, o.amount_uah from subscriptions s join orders o on o.id = s.id where s.user_id = ${userId} and s.status <> 'ended'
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

// ---- Recurring payments: WayForPay does the charging, we only start, stop and check. ----

export type RuleCommand = "STATUS" | "SUSPEND" | "RESUME" | "REMOVE";
export interface RuleAnswer { ok: boolean; code: number; status?: string; next?: Date }
type Post = (url: string, body: unknown) => Promise<Record<string, unknown>>;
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

/** After a stop, access ends with the paid period; with a renewal ahead there are a few days in hand. */
const setGrace = (sql: Sql, id: string, on: boolean) => sql`update orders o set access_until = s.next_charge_at + make_interval(days => ${on ? GRACE_DAYS : 0}, hours => 11)
  from subscriptions s where s.id = ${id} and o.subscription_id = s.id and o.status = 'approved'
    and o.access_until = (select max(access_until) from orders x where x.subscription_id = s.id and x.status = 'approved')`;

/**
 * One tap. The wish is written down first: if the bank does not answer, the worker keeps trying,
 * and money taken in between is returned. "stopped" is only said once the bank confirmed.
 */
export async function stopSubscription(sql: Sql, cfg: WfpConfig, userId: string, o: { now?: Date; send?: Post } = {}): Promise<"stopped" | "stopping" | "none"> {
  const [s] = await sql`update subscriptions set status = 'stopping', stop_asked_at = coalesce(stop_asked_at, ${o.now ?? new Date()}) where user_id = ${userId} and status in ('active','stopping') returning id`;
  return s ? finishStop(sql, cfg, s.id as string, o.send) : "none";
}
async function finishStop(sql: Sql, cfg: WfpConfig, id: string, send?: Post): Promise<"stopped" | "stopping"> {
  let ok = false;
  try { ok = (await rule(cfg, "SUSPEND", id, send)).ok; } catch { /* the worker repeats it */ }
  if (!ok) return "stopping";
  await sql`update subscriptions set status = 'stopped' where id = ${id} and status = 'stopping'`;
  await setGrace(sql, id, false);
  return "stopped";
}

/** Turns a stopped renewal back on while its paid period lasts. */
export async function resumeSubscription(sql: Sql, cfg: WfpConfig, userId: string, o: { now?: Date; send?: Post } = {}): Promise<boolean> {
  const [s] = await sql`select id from subscriptions where user_id = ${userId} and status = 'stopped' and next_charge_at > ${new Date(+(o.now ?? new Date()) + DAY)} order by created_at desc limit 1`;
  if (!s) return false;
  try { if (!(await rule(cfg, "RESUME", s.id as string, o.send)).ok) return false; } catch { return false; }
  await sql`update subscriptions set status = 'active', stop_asked_at = null where id = ${s.id}`;
  await setGrace(sql, s.id as string, true);
  return true;
}

/** Before an account goes: the rule must not go on charging a card nobody can see any more. */
export async function stopForDeletion(sql: Sql, cfg: WfpConfig | null, userId: string, send?: Post): Promise<void> {
  if (cfg?.password) await stopSubscription(sql, cfg, userId, { send });
  else await sql`update subscriptions set status = 'stopping', stop_asked_at = coalesce(stop_asked_at, now()) where user_id = ${userId} and status = 'active'`;
}

/** Hourly: repeat stops the bank did not confirm, close finished rules, and compare our dates with theirs. */
export async function checkSubscriptions(sql: Sql, cfg: WfpConfig, o: { now?: Date; send?: Post; log?: (...a: unknown[]) => void } = {}): Promise<{ stopped: string[]; ended: number; checked: number }> {
  const now = o.now ?? new Date(), out = { stopped: [] as string[], ended: 0, checked: 0 };
  for (const s of await sql`select id from subscriptions where status = 'stopping'`) if ((await finishStop(sql, cfg, s.id as string, o.send)) === "stopped") out.stopped.push(s.id as string);
  for (const s of await sql`select id from subscriptions where status = 'stopped' and next_charge_at < ${new Date(+now + DAY)}`) {
    try { if (!(await rule(cfg, "REMOVE", s.id as string, o.send)).ok) continue; } catch { continue; }
    await sql`update subscriptions set status = 'ended' where id = ${s.id}`; out.ended++;
  }
  for (const s of await sql`select id, next_charge_at from subscriptions where status = 'active' and (checked_at is null or checked_at < ${new Date(+now - 20 * 3_600_000)}) limit 200`) {
    try {
      const r = await rule(cfg, "STATUS", s.id as string, o.send);
      out.checked++;
      // Stopped on WayForPay's own site, or all charges done: our page must not promise another one.
      if (["Removed", "Completed", "Suspended"].includes(r.status ?? "")) { await sql`update subscriptions set status = ${r.status === "Suspended" ? "stopped" : "ended"}, checked_at = ${now} where id = ${s.id}`; await setGrace(sql, s.id as string, false); }
      else await sql`update subscriptions set checked_at = ${now}, next_charge_at = ${r.next && r.next > now ? r.next : s.next_charge_at} where id = ${s.id}`;
    } catch (e) { o.log?.("subscription check", s.id, String(e)); }
  }
  return out;
}

// ---- Refunds: the person asks with one button, somebody in the admin panel sends the money. ----

export type RefundReason = "first_14_days" | "found_job" | "charged_after_stop" | "other";
/** What can be returned for a payment right now, and why. Null when nothing. */
export function refundable(o: { plan: string; amount: number; status: string; paidAt: Date | null; first: boolean }, now = new Date()): { amount: number; reason: RefundReason } | null {
  if (o.status !== "approved" || !o.paidAt || !o.amount || !isPlan(o.plan)) return null;
  if (o.first && +now - +o.paidAt <= REFUND_DAYS * DAY) return { amount: o.amount, reason: "first_14_days" };
  if (o.plan !== "months_3") return null;
  // Three months cost no more than the months that were used: each one started counts at the monthly price.
  let used = 1;
  while (used < 3 && now >= addMonths(o.paidAt, used)) used++;
  const left = o.amount - used * PLANS.copilot_month.uah;
  return left > 0 ? { amount: left, reason: "found_job" } : null;
}

export async function askRefund(sql: Sql, userId: string, orderId: string, now = new Date()): Promise<{ amount: number; reason: RefundReason } | null> {
  const [o] = await sql`select o.*, not exists (select 1 from orders e where e.user_id = o.user_id and e.amount_uah > 0 and e.paid_at < o.paid_at and e.status in ('approved','refunded')) as first
    from orders o where o.id = ${orderId} and o.user_id = ${userId}`;
  const r = o && refundable({ plan: o.plan, amount: o.amount_uah, status: o.status, paidAt: o.paid_at, first: o.first }, now);
  if (!r) return null;
  await sql`insert into refund_requests (order_id, amount_uah, reason) values (${orderId}, ${r.amount}, ${r.reason}) on conflict do nothing`;
  return r;
}

export interface RefundRow { id: number; orderId: string; email: string | null; userId: string | null; plan: string; paid: number; amount: number; reason: RefundReason; at: Date; doneAt: Date | null }
export async function refundRequests(sql: Sql, o: { userId?: string; open?: boolean } = {}): Promise<RefundRow[]> {
  const rows = await sql`select r.*, o.plan, o.amount_uah as paid, o.user_id, u.email from refund_requests r join orders o on o.id = r.order_id left join auth.users u on u.id = o.user_id
    where ${o.userId ? sql`o.user_id = ${o.userId}` : sql`true`} and ${o.open ? sql`r.done_at is null` : sql`true`} order by r.created_at desc limit 100`;
  return rows.map((r) => ({ id: Number(r.id), orderId: r.order_id, email: r.email, userId: r.user_id, plan: r.plan, paid: r.paid, amount: r.amount_uah, reason: r.reason, at: r.created_at, doneAt: r.done_at }));
}

/** Sends the money back through WayForPay. Access ends, and a renewal is stopped with it. */
export async function payRefund(sql: Sql, cfg: WfpConfig, requestId: number, o: { now?: Date; send?: Post } = {}): Promise<{ ok: boolean; note?: string; userId?: string | null; amount?: number }> {
  const now = o.now ?? new Date();
  const [r] = await sql`select r.*, o.user_id, o.subscription_id from refund_requests r join orders o on o.id = r.order_id where r.id = ${requestId} and r.done_at is null`;
  if (!r) return { ok: false, note: "Цей запит уже закрито" };
  const amount = String(r.amount_uah);
  let a: Record<string, unknown>;
  try {
    a = await (o.send ?? post)(API_URL, { transactionType: "REFUND", merchantAccount: cfg.account, orderReference: r.order_id, amount, currency: "UAH", comment: "Повернення коштів", merchantSignature: hmac([cfg.account, r.order_id, amount, "UAH"], cfg.secret), apiVersion: 1 });
  } catch { return { ok: false, note: "WayForPay не відповів" }; }
  if (!["Refunded", "Voided", "RefundInProcessing"].includes(String(a.transactionStatus))) return { ok: false, note: String(a.reason ?? a.transactionStatus ?? "відмова") };
  if (r.subscription_id && r.user_id && cfg.password && r.reason !== "charged_after_stop") await stopSubscription(sql, cfg, r.user_id, o);
  await sql`update orders set status = 'refunded', access_until = least(access_until, ${now}), refund_uah = ${r.amount_uah}, refunded_at = ${now} where id = ${r.order_id}`;
  await sql`update refund_requests set done_at = ${now} where id = ${requestId}`;
  return { ok: true, userId: r.user_id, amount: r.amount_uah };
}

/** Renewals to warn about: three days ahead, once per charge. */
export async function dueRenewals(sql: Sql, now = new Date()): Promise<{ id: string; userId: string; email: string; amount: number; at: Date; card: string | null; chatId: number | null }[]> {
  const rows = await sql`select s.id, s.user_id, s.next_charge_at, s.card, o.amount_uah, u.email, p.telegram_chat_id from subscriptions s join orders o on o.id = s.id join auth.users u on u.id = s.user_id join profiles p on p.user_id = s.user_id
    where s.status = 'active' and s.next_charge_at between ${now} and ${new Date(+now + 3.5 * DAY)} and s.reminded_for is distinct from s.next_charge_at`;
  return rows.map((r) => ({ id: r.id, userId: r.user_id, email: r.email, amount: r.amount_uah, at: r.next_charge_at, card: r.card, chatId: r.telegram_chat_id == null ? null : Number(r.telegram_chat_id) }));
}
export const markReminded = (sql: Sql, id: string, at: Date) => sql`update subscriptions set reminded_for = ${at} where id = ${id}`;

/** One-off periods that end within a week, for a note that nothing will be charged. */
export async function endingSoon(sql: Sql, now = new Date()): Promise<{ orderId: string; userId: string; email: string; until: Date }[]> {
  const rows = await sql`select o.id, o.user_id, u.email, o.access_until from orders o join auth.users u on u.id = o.user_id
    where o.status = 'approved' and o.plan <> 'gift' and not o.renews and o.access_until between ${now} and ${new Date(+now + 7 * DAY)}
      and not exists (select 1 from orders x where x.user_id = o.user_id and x.status = 'approved' and x.access_until > o.access_until)`;
  return rows.map((r) => ({ orderId: r.id, userId: r.user_id, email: r.email, until: r.access_until }));
}
