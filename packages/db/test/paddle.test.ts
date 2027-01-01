import { createHmac } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Pay, type Sql, accessOf, applyPaddle, askRefund, checkSubscriptions, createPaddleOrder, currenciesFor, ensureProfile, localTime, mailAfterPayment, migrate, paddleApi, payRefund, refundRequests, resumeSubscription, saveWays, stopSubscription, subscriptionOf, verifyPaddle, voiceOf } from "../src/index.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const cfg = { key: "k", secret: "pdl_ntfset_test", clientToken: "test_x", payUrl: "https://example.test/pay", sandbox: true }, pay: Pay = { wfp: null, paddle: cfg };
const now = new Date("2027-01-05T12:00:00Z"), DAY = 86_400_000;

describe("signatures", () => {
  const raw = '{"event_type":"x"}', ts = Math.floor(+now / 1000), sign = (secret: string, t = ts) => `h1=${createHmac("sha256", secret).update(`${t}:${raw}`).digest("hex")}`;
  it("accepts our secret, also among two, and nothing else", () => {
    expect(verifyPaddle(raw, `ts=${ts};${sign(cfg.secret)}`, cfg.secret, now)).toBe(true);
    expect(verifyPaddle(raw, `ts=${ts};${sign("new one")};${sign(cfg.secret)}`, cfg.secret, now)).toBe(true);
    expect(verifyPaddle(raw, `ts=${ts};${sign("other")}`, cfg.secret, now)).toBe(false);
    expect(verifyPaddle(raw + " ", `ts=${ts};${sign(cfg.secret)}`, cfg.secret, now)).toBe(false);
    expect(verifyPaddle(raw, `ts=${ts};${sign(cfg.secret)}`, cfg.secret, new Date(+now + 10 * 60_000))).toBe(false);
    expect(verifyPaddle(raw, null, cfg.secret, now)).toBe(false);
  });
  it("offers each country the currency it can pay in", () => {
    const both: Pay = { paddle: cfg, wfp: { account: "a", secret: "s", domain: "d", serviceUrl: "u", returnUrl: "r" } };
    expect(currenciesFor("UA", both)).toEqual(["UAH", "USD"]);
    expect(currenciesFor("BR", both)).toEqual(["USD", "UAH"]);
    expect(currenciesFor("UA", pay)).toEqual(["USD"]);
  });
  it("knows when it is morning for a person", () => {
    expect(localTime("Asia/Tokyo", new Date("2027-01-04T00:10:00Z"))).toEqual({ hour: 9, monday: true });
    expect(localTime("America/New_York", new Date("2027-01-04T00:10:00Z"))).toEqual({ hour: 19, monday: false });
    expect(localTime("no/such", new Date("2027-01-04T00:10:00Z")).hour).toBe(0);
  });
});

describe("paddle", () => {
  const name = `air_paddle_${process.pid}_${Date.now()}`;
  let admin: Sql, sql: Sql;
  const uid = "7b3c4d5e-6f7a-4b2c-9d3e-4f5a6b7c8d9e";
  const calls: { method: string; path: string; body?: any }[] = [];
  let answer: (path: string) => Record<string, unknown> = () => ({});
  const real = paddleApi.call;
  let order = "";
  const txn = (o: Record<string, unknown>) => ({ event_type: "transaction.completed", data: { id: "txn_1", origin: "api", currency_code: "USD", custom_data: { order }, subscription_id: "sub_1", billing_period: { ends_at: "2027-02-05T12:00:00Z" }, details: { totals: { total: "1900" } }, payments: [{ method_details: { card: { last4: "4242" } } }], ...o } });

  beforeAll(async () => {
    admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database ${name}`);
    const u = new URL(ADMIN); u.pathname = `/${name}`;
    sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
    await migrate(sql, { authStub: true });
    await sql`insert into auth.users (id, email) values (${uid}, 'world@example.test')`; await ensureProfile(sql, uid);
    paddleApi.call = async (_c, method, path, body) => { calls.push({ method, path, body }); return { ok: true, status: 200, data: answer(path) }; };
  });
  beforeEach(() => { calls.length = 0; });
  afterAll(async () => { paddleApi.call = real; await sql?.end(); await admin?.unsafe(`drop database if exists ${name} with (force)`); await admin?.end(); });

  it("remembers language, zone and country, and ignores nonsense", async () => {
    await saveWays(sql, uid, { locale: "uk", tz: "America/Sao_Paulo", country: "BR" });
    await saveWays(sql, uid, { locale: "xx", tz: "Mars/Base'", country: "ZZZ" });
    const v = await voiceOf(sql, uid);
    expect([v.t.locale, v.tz, v.country]).toEqual(["uk", "America/Sao_Paulo", "BR"]);
    await saveWays(sql, uid, { locale: "en" });
  });

  it("opens a transaction at our price, and access when it is paid", async () => {
    answer = () => ({ id: "txn_1" });
    const to = new URL((await createPaddleOrder(sql, cfg, uid, "copilot_month", { name: "A month", now }))!);
    order = to.searchParams.get("order")!;
    expect(to.searchParams.get("_ptxn")).toBe("txn_1");
    expect(calls[0]!.body.items[0].price).toMatchObject({ unit_price: { amount: "1900", currency_code: "USD" }, billing_cycle: { interval: "month", frequency: 1 }, tax_mode: "internal" });
    expect((await applyPaddle(sql, txn({ details: { totals: { total: "100" } } }), now)).what).toBe("ignored");
    expect((await applyPaddle(sql, { ...txn({}), event_type: "transaction.payment_failed" }, now)).what).toBe("ignored");
    expect(await applyPaddle(sql, txn({}), now)).toMatchObject({ what: "approved", fresh: true, orderId: order });
    expect(await applyPaddle(sql, txn({}), now)).toMatchObject({ what: "approved", fresh: false });
    expect(await accessOf(sql, uid, now, true)).toMatchObject({ plan: "paid", sub: { status: "active", provider: "paddle", currency: "USD", amount: 19, card: "•••• 4242" } });
  });

  it("writes the receipt in the person's language and money", async () => {
    process.env.SMTP_URL = "smtp://x"; process.env.MAIL_FROM = "a@b.c";
    expect(await mailAfterPayment(sql, { what: "approved", orderId: order, userId: uid, fresh: true }, "https://example.test", 14)).toBe("receipt");
    const [m] = await sql`select subject, body from mails where once_key = ${`receipt:${order}`}`;
    expect(m!.subject).toBe("We received your payment of $19");
    expect(m!.body).toContain("It renews on 5 February 2027");
    delete process.env.SMTP_URL; delete process.env.MAIL_FROM;
  });

  it("renews, stops, resumes", async () => {
    const at = new Date("2027-02-05T12:05:00Z"), next = { id: "txn_2", origin: "subscription_recurring", custom_data: null, billing_period: { ends_at: "2027-03-05T12:00:00Z" } };
    expect(await applyPaddle(sql, { ...txn(next), event_type: "transaction.payment_failed" }, at)).toMatchObject({ what: "renewal_declined", fresh: true });
    expect(await applyPaddle(sql, txn(next), at)).toMatchObject({ what: "renewed", fresh: true });
    expect((await subscriptionOf(sql, uid))!.nextChargeAt!.toISOString().slice(0, 10)).toBe("2027-03-05");
    expect(await stopSubscription(sql, pay, uid, { now: at })).toBe("stopped");
    expect(calls.at(-1)).toMatchObject({ method: "POST", path: "/subscriptions/sub_1/cancel", body: { effective_from: "next_billing_period" } });
    expect(await resumeSubscription(sql, pay, uid, { now: at })).toBe(true);
    expect(calls.at(-1)).toMatchObject({ method: "PATCH", body: { scheduled_change: null } });
    answer = () => ({ status: "active", scheduled_change: { action: "cancel" } });
    await checkSubscriptions(sql, pay, { now: at });
    expect((await subscriptionOf(sql, uid))!.status).toBe("stopped"); // they cancelled from Paddle's own letter
  });

  it("returns money: asks Paddle, waits for its yes, and comes back after a no", async () => {
    await sql`update orders set paid_at = ${now} where id = ${order}`;
    await askRefund(sql, uid, order, new Date(+now + DAY));
    const [r] = await refundRequests(sql, { userId: uid, open: true });
    expect(r).toMatchObject({ amount: 19, currency: "USD", provider: "paddle" });
    answer = () => ({ status: "pending_approval" });
    expect(await payRefund(sql, pay, r!.id, { now })).toMatchObject({ ok: true, sent: true });
    expect(calls.find((c) => c.path === "/adjustments")!.body).toMatchObject({ type: "full", transaction_id: "txn_1" });
    const adj = (status: string) => ({ event_type: "adjustment.updated", data: { action: "refund", status, transaction_id: "txn_1", totals: { total: "1900" } } });
    await applyPaddle(sql, adj("rejected"), now);
    expect((await refundRequests(sql, { userId: uid, open: true }))[0]!.sentAt).toBeNull();
    expect(await applyPaddle(sql, adj("approved"), now)).toMatchObject({ what: "refunded", fresh: true });
    expect(await refundRequests(sql, { userId: uid, open: true })).toEqual([]);
  });
});
