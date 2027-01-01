import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { PRICES } from "@air/core";
import type { Sql } from "./client.js";
import { type AppliedOrder, PLANS, type Plan, type RuleAnswer, type RuleCommand, accessUntil, markRefunded, settleFirst, settleRenewal } from "./payments.js";

/**
 * Paddle sells to people outside Ukraine: it is the seller of record, so it counts and pays
 * the sales tax of every country. Prices live in our code and go with each request, there is
 * nothing to set up in their catalogue. Shapes follow @paddle/paddle-node-sdk 3.13; amounts
 * are strings in cents.
 */
export interface PaddleConfig { key: string; secret: string; /** Public, for the page with the card form. */ clientToken: string; payUrl: string; sandbox: boolean }

export function paddleFromEnv(env: Record<string, string | undefined> = process.env): PaddleConfig | null {
  const { PADDLE_API_KEY: key, PADDLE_WEBHOOK_SECRET: secret, PADDLE_CLIENT_TOKEN: clientToken, APP_URL: app } = env;
  if (!key || !secret || !clientToken || !app) return null;
  return { key, secret, clientToken, payUrl: `${app}/pay`, sandbox: env.PADDLE_SANDBOX === "1" };
}

type Json = Record<string, any>;
/** One request to Paddle's API; the tests put their own in its place. */
export const paddleApi = {
  async call(cfg: PaddleConfig, method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: Json; error?: string }> {
    const r = await fetch(`https://${cfg.sandbox ? "sandbox-api" : "api"}.paddle.com${path}`, {
      method, headers: { authorization: `Bearer ${cfg.key}`, "content-type": "application/json" },
      ...(body !== undefined && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json().catch(() => ({}))) as Json;
    return { ok: r.ok, status: r.status, data: j.data ?? {}, error: j.error?.detail ?? j.error?.code };
  },
};
const cents = (n: number) => String(Math.round(n * 100));

/** Writes the order down and opens a transaction for it. Returns where to send the person. */
export async function createPaddleOrder(sql: Sql, cfg: PaddleConfig, userId: string, plan: Plan, o: { name: string; now?: Date; jobId?: string }): Promise<string | null> {
  const now = o.now ?? new Date(), price = PRICES.USD[plan], renews = plan === "copilot_month";
  const ref = `air-${now.getTime()}-${randomBytes(4).toString("hex")}`;
  const until = await accessUntil(sql, userId), from = until && until > now ? until : now;
  await sql`insert into orders (id, user_id, plan, amount, currency, provider, job_id, renews, starts_at) values (${ref}, ${userId}, ${plan}, ${price}, 'USD', 'paddle', ${o.jobId ?? null}, ${renews}, ${from})`;
  const r = await paddleApi.call(cfg, "POST", "/transactions", {
    items: [{ quantity: 1, price: {
      description: plan, name: o.name, tax_mode: "internal", unit_price: { amount: cents(price), currency_code: "USD" }, quantity: { minimum: 1, maximum: 1 },
      ...(renews && { billing_cycle: { interval: "month", frequency: PLANS[plan].months } }), product: { name: o.name, tax_category: "saas" },
    } }],
    currency_code: "USD", collection_mode: "automatic", custom_data: { order: ref }, checkout: { url: cfg.payUrl },
  });
  if (!r.ok || !r.data.id) { await sql`update orders set status = 'expired' where id = ${ref}`; return null; }
  await sql`update orders set provider_id = ${r.data.id} where id = ${ref}`;
  return `${cfg.payUrl}?_ptxn=${encodeURIComponent(r.data.id)}&order=${ref}`;
}

/** Header "ts=...;h1=..." over "<ts>:<raw body>". Two h1 come while a secret is being changed. */
export function verifyPaddle(raw: string, header: string | null, secret: string, now = new Date(), tolerance = 60): boolean {
  const parts = (header ?? "").split(";").map((p) => p.split("=") as [string, string]), ts = parts.find(([k]) => k === "ts")?.[1];
  if (!ts || !/^\d+$/.test(ts) || Math.abs(+now / 1000 - Number(ts)) > tolerance) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${ts}:${raw}`).digest("hex"));
  return parts.some(([k, v]) => { const got = Buffer.from(v ?? ""); return k === "h1" && got.length === want.length && timingSafeEqual(got, want); });
}

const card = (d: Json): string | null => { const c = (d.payments ?? []).map((p: Json) => p.method_details?.card).find(Boolean); return c?.last4 ? `•••• ${c.last4}` : null; };

/** Applies a verified event. Safe to repeat: Paddle sends the same one again when it is not sure we got it. */
export async function applyPaddle(sql: Sql, ev: Json, now = new Date()): Promise<AppliedOrder> {
  const d: Json = ev.data ?? {}, type = String(ev.event_type);
  return sql.begin(async (_tx): Promise<AppliedOrder> => {
    const tx = _tx as unknown as Sql;
    if (type === "transaction.completed" || type === "transaction.payment_failed") {
      const ok = type === "transaction.completed", amount = Number(d.details?.totals?.total) / 100, next = d.billing_period?.ends_at ? new Date(d.billing_period.ends_at) : undefined;
      const paid = { card: card(d), providerId: d.id as string, now };
      if (d.origin === "subscription_recurring" && d.subscription_id) {
        const [sub] = await tx`select s.*, f.plan, f.amount, f.currency from subscriptions s join orders f on f.id = s.id where s.provider_id = ${d.subscription_id} for update of s`;
        if (!sub) return { what: "ignored" };
        const [o] = await tx`select * from orders where id = ${d.id} for update`;
        return settleRenewal(tx, sub, o, { ...paid, id: d.id, amount, currency: d.currency_code, ok, next });
      }
      const [o] = await tx`select * from orders where provider = 'paddle' and id = ${String(d.custom_data?.order ?? "")} for update`;
      // A declined card stays on the payment page with the person, who simply tries another one.
      if (!o || !ok || d.currency_code !== o.currency || amount !== o.amount) return { what: "ignored" };
      return settleFirst(tx, o, { ...paid, ...(d.subscription_id && next && { sub: { id: d.subscription_id, next } }) });
    }
    if (type === "subscription.updated" || type === "subscription.canceled") {
      const [s] = await tx`select * from subscriptions where provider_id = ${String(d.id)} for update`;
      if (!s) return { what: "ignored" };
      const gone = d.status === "canceled", leaving = d.scheduled_change?.action === "cancel";
      const status = gone ? "ended" : leaving ? "stopped" : s.status === "stopping" ? "stopping" : d.status === "active" ? "active" : s.status;
      await tx`update subscriptions set status = ${status}, next_charge_at = ${d.next_billed_at ? new Date(d.next_billed_at) : s.next_charge_at}, checked_at = ${now} where id = ${s.id}`;
      return { what: "ignored" };
    }
    if (type.startsWith("adjustment.") && ["refund", "chargeback"].includes(d.action)) {
      const [o] = await tx`select * from orders where provider = 'paddle' and provider_id = ${String(d.transaction_id)} for update`;
      if (!o) return { what: "ignored" };
      const id = { orderId: o.id as string, userId: o.user_id as string | null };
      if (d.status === "approved") {
        if (o.status === "refunded") return { what: "refunded", ...id, fresh: false };
        await markRefunded(tx, o.id, Math.min(o.amount, Number(d.totals?.total) / 100 || o.amount), now);
        return { what: "refunded", ...id, fresh: true };
      }
      // Paddle said no: the request goes back to the list, for a person to sort out.
      if (d.status === "rejected") await tx`update refund_requests set sent_at = null where order_id = ${o.id} and done_at is null`;
    }
    return { what: "ignored" };
  }) as Promise<AppliedOrder>;
}

/** Stop and resume the way WayForPay's rules do it, so the rest of the code has one set of commands. */
export async function paddleRule(cfg: PaddleConfig, what: RuleCommand, id: string): Promise<RuleAnswer> {
  const path = `/subscriptions/${encodeURIComponent(id)}`;
  const r = what === "SUSPEND" ? await paddleApi.call(cfg, "POST", `${path}/cancel`, { effective_from: "next_billing_period" })
    : what === "RESUME" ? await paddleApi.call(cfg, "PATCH", path, { scheduled_change: null })
    : await paddleApi.call(cfg, "GET", path);
  const off = r.data.status === "canceled" || r.data.scheduled_change?.action === "cancel";
  const next = r.data.next_billed_at ? new Date(r.data.next_billed_at) : undefined;
  // A cancelled subscription cannot be cancelled again; ask how it stands before calling that a failure.
  if (what === "SUSPEND" && !r.ok) { const s = await paddleApi.call(cfg, "GET", path); return { ok: s.data.status === "canceled" || s.data.scheduled_change?.action === "cancel", code: r.status }; }
  // Nothing to remove by hand: a scheduled cancellation happens by itself.
  return { ok: r.ok, code: r.status, next, status: r.data.status === "canceled" ? "Removed" : off ? "Suspended" : "Active" };
}

/** amount null returns everything. Most refunds wait for Paddle's own check first. */
export async function paddleRefund(cfg: PaddleConfig, txn: string, amount: number | null): Promise<{ ok: boolean; status?: string; note?: string }> {
  try {
    let items;
    if (amount !== null) {
      const t = await paddleApi.call(cfg, "GET", `/transactions/${encodeURIComponent(txn)}`), line = t.data.details?.line_items?.[0]?.id;
      if (!line) return { ok: false, note: t.error };
      items = [{ item_id: line, type: "partial", amount: cents(amount) }];
    }
    const r = await paddleApi.call(cfg, "POST", "/adjustments", { action: "refund", type: items ? "partial" : "full", reason: "Requested by the customer", transaction_id: txn, ...(items && { items, tax_mode: "internal" }) });
    return { ok: r.ok, status: r.data.status, note: r.error };
  } catch { return { ok: false }; }
}
