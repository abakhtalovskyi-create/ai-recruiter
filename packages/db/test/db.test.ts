import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type CvExtraction, parseDjinniList, toProfile } from "@air/core";
import {
  type Sql, accessOf, accessUntil, addMonths, applyCallback, callbackAnswer, checkSubscriptions, closeStale, confirmFacts, createOrder, deleteUserData, ensureProfile, jobsNeedingDetails,
  loadProfile, mailAfterPayment, migrate, openJobs, payRefund, refundRequests, refundable, resumeSubscription, saveDetail, saveDraft, saveJobs, saveProfile, sendWaitingMail, stopSubscription, subscriptionOf, verifyCallback,
} from "../src/index.js";

// Needs a Postgres with pgvector. CI and local: postgres://postgres:postgres@localhost:5432/postgres
const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_test_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql;

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql, { authStub: true });
});
afterAll(async () => {
  await sql?.end();
  await admin?.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

const fixture = (f: string) => readFileSync(new URL(`../../core/test/fixtures/${f}`, import.meta.url), "utf8");

describe("migrations", () => {
  it("are idempotent", async () => {
    expect(await migrate(sql, { authStub: true })).toEqual([]);
    const q = await sql`select count(*)::int as n from crawl_queries where source = 'djinni'`;
    expect(q[0]!.n).toBeGreaterThan(10);
  });
});

describe("jobs store", () => {
  const t0 = new Date("2026-12-20T06:00:00Z");
  const jobs = parseDjinniList(fixture("djinni-list.html"));

  it("inserts once, then refreshes", async () => {
    const a = await saveJobs(sql, jobs, t0);
    expect(a.inserted).toBe(jobs.length);
    const b = await saveJobs(sql, jobs, new Date(t0.getTime() + 86_400_000));
    expect(b.inserted).toBe(0);
    const [r] = await sql`select first_seen_at, last_seen_at from jobs where id = ${jobs[0]!.id}`;
    expect(r!.last_seen_at.getTime()).toBeGreaterThan(r!.first_seen_at.getTime());
  });

  it("flags a new id with the same company and title as a repost", async () => {
    const j = jobs[0]!;
    const copy = { ...j, id: `${j.id}-again`, externalId: `${j.externalId}-again` };
    const r = await saveJobs(sql, [copy], new Date(t0.getTime() + 2 * 86_400_000));
    expect(r.reposts).toBe(1);
    const [row] = await sql`select repost_of, ghost_signals from jobs where id = ${copy.id}`;
    expect(row!.repost_of).toBe(j.id);
    expect(JSON.stringify(row!.ghost_signals)).toContain("repost");
  });

  it("stores detail stats as signals plus a snapshot", async () => {
    const need = await jobsNeedingDetails(sql, 100, 24, t0);
    expect(need.length).toBeGreaterThan(0);
    await saveDetail(sql, need[0]!.id, { views30d: 400, applications30d: 70, responseActivity: "Low", publishedAt: "2026-12-01T00:00:00Z" }, t0);
    const [j] = await sql`select signals, published_at from jobs where id = ${need[0]!.id}`;
    expect(j!.signals.applications30d).toBe(70);
    const s = await sql`select * from job_snapshots where job_id = ${need[0]!.id}`;
    expect(s).toHaveLength(1);
    expect((await jobsNeedingDetails(sql, 100, 24, t0)).map((x) => x.id)).not.toContain(need[0]!.id);
  });

  it("returns one open job per company+title and closes stale ones", async () => {
    const now = new Date(t0.getTime() + 2 * 86_400_000);
    const open = await openJobs(sql, { now });
    expect(open.length).toBe(jobs.length); // the repost collapses into its original
    expect(open[0]!.firstSeenAt).toBeDefined();
    const closed = await closeStale(sql, "djinni", 1, new Date(t0.getTime() + 4 * 86_400_000));
    expect(closed).toBe(jobs.length + 1);
    expect(await openJobs(sql, { now })).toHaveLength(0);
  });
});

describe("profile store", () => {
  const uid = "6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b";
  const x = JSON.parse(readFileSync(new URL("../../../scripts/concierge/sample/extraction.json", import.meta.url), "utf8")) as CvExtraction;

  it("saves, loads and confirms an extracted CV", async () => {
    await sql`insert into auth.users (id) values (${uid})`;
    await ensureProfile(sql, uid, "Олена");
    const saved = await saveProfile(sql, toProfile(uid, x, { workAuthorization: ["UA"], workplaces: ["remote"] }));
    const back = await loadProfile(sql, uid);
    expect(back!.facts).toHaveLength(x.facts.length);
    expect(back!.facts.every((f) => !f.confirmed)).toBe(true);
    const proven = back!.skills.find((s) => s.proof.length)!;
    expect(saved.facts.map((f) => f.id)).toContain(proven.proof[0]);
    const n = await confirmFacts(sql, uid, back!.facts.slice(0, 2).map((f) => f.id));
    expect(n).toBe(2);
    expect((await loadProfile(sql, uid))!.facts.filter((f) => f.confirmed)).toHaveLength(2);
  });

  it("deletes everything on request", async () => {
    await deleteUserData(sql, uid);
    expect(await loadProfile(sql, uid)).toBeUndefined();
    expect((await sql`select count(*)::int as n from facts where user_id = ${uid}`)[0]!.n).toBe(0);
  });
});

describe("applications", () => {
  const uid = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
  const now = new Date("2026-12-25T10:00:00Z");
  it("drafts, applies, reminds, and counts the funnel", async () => {
    const { saveDraft, markApplied, setStatus, listApplications, dueReminders, markGhosted, funnel, linkTelegram } = await import("../src/index.js");
    await sql`insert into auth.users (id) values (${uid})`;
    await ensureProfile(sql, uid);
    await linkTelegram(sql, uid, 777);
    const [j1, j2] = parseDjinniList(fixture("djinni-list.html"));
    await saveJobs(sql, [j1!, j2!], now);
    await saveDraft(sql, uid, j1!.id, { language: "uk", headline: "h", cvLines: [{ text: "a", factIds: [] }], message: [], dropped: [], source: "template" });
    const a1 = await markApplied(sql, uid, j1!.id, "djinni", now);
    expect(await markApplied(sql, uid, j1!.id, "djinni", now)).toBe(a1); // idempotent
    await markApplied(sql, uid, j2!.id, "djinni", now);
    expect(await dueReminders(sql, new Date(now.getTime() + 6 * 86_400_000))).toHaveLength(0);
    const due = await dueReminders(sql, new Date(now.getTime() + 8 * 86_400_000));
    expect(due.map((d) => d.chatId)).toEqual([777, 777]);
    await setStatus(sql, uid, a1, "interview", new Date(now.getTime() + 9 * 86_400_000));
    expect(await markGhosted(sql, new Date(now.getTime() + 30 * 86_400_000))).toBe(1);
    const list = await listApplications(sql, uid);
    expect(list.map((a) => a.status).sort()).toEqual(["ghosted", "interview"]);
    expect(await funnel(sql, uid, new Date(now.getTime() - 86_400_000), new Date(now.getTime() + 86_400_000)))
      .toEqual({ applied: 2, answered: 1, interviews: 1, offers: 0, rejected: 0, ghosted: 1 });
  });
});

describe("payments", () => {
  const uid = "2b3c4d5e-6f7a-4b2c-9d3e-4f5a6b7c8d9e";
  const cfg = { account: "test_merch", secret: "flk3409refn54t54t*FNJRET", domain: "example.test", serviceUrl: "https://example.test/api/pay/wayforpay", returnUrl: "https://example.test/api/pay/return", password: "p" };
  const pay = { wfp: cfg, paddle: null };
  const now = new Date("2026-12-31T12:00:00Z"), DAY = 86_400_000;
  const hmac = (...p: unknown[]) => createHmac("md5", cfg.secret).update(p.join(";")).digest("hex");
  const cb = (orderReference: unknown, amount: number, transactionStatus = "Approved") => {
    const c = { merchantAccount: "test_merch", orderReference: String(orderReference), amount, currency: "UAH", authCode: "541963", cardPan: "41****8217", transactionStatus, reasonCode: 1100 };
    return { ...c, merchantSignature: hmac(c.merchantAccount, c.orderReference, c.amount, c.currency, c.authCode, c.cardPan, c.transactionStatus, c.reasonCode) };
  };
  /** The bank: remembers what it was asked and answers as told. */
  const bank = (code = 4100, extra: Record<string, unknown> = {}) => { const calls: [string, string][] = []; return { calls, send: async (_: string, b: unknown) => { const x = b as Record<string, string>; calls.push([x.requestType ?? x.transactionType!, x.orderReference!]); return { reasonCode: code, ...extra }; } }; };
  let month = "";

  beforeAll(async () => { await sql`insert into auth.users (id, email) values (${uid}, 'pay@example.test')`; await ensureProfile(sql, uid); });

  it("counts months by the calendar", () => {
    expect(addMonths(now, 1).toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(addMonths(new Date("2027-01-31T12:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(addMonths(now, 3).toISOString().slice(0, 10)).toBe("2027-03-31");
  });

  it("gives three letters for free and never counts a vacancy twice", async () => {
    const d = { headline: "", cvLines: [], message: [], dropped: [], source: "llm" } as never;
    expect(await accessOf(sql, uid, now, true)).toMatchObject({ plan: "free", freeLeft: 3, canWrite: true });
    const jobs = await sql<{ id: string }[]>`select id from jobs limit 3`;
    await saveDraft(sql, uid, jobs[0]!.id, d, true); await saveDraft(sql, uid, jobs[0]!.id, d, true); await saveDraft(sql, uid, jobs[1]!.id, d, false);
    expect((await accessOf(sql, uid, now, true)).freeLeft).toBe(2);
    await sql`update drafts set free = true where user_id = ${uid}`;
    expect((await accessOf(sql, uid, now, false))).toMatchObject({ plan: "beta", canWrite: true });
  });

  it("creates a signed order that renews, accepts only a valid callback, opens access once", async () => {
    const f = await createOrder(sql, cfg, uid, "copilot_month", { now, email: "pay@example.test" });
    month = String(f.orderReference);
    expect(f.merchantSignature).toBe(hmac("test_merch", "example.test", f.orderReference, f.orderDate, 399, "UAH", "Software for preparing job applications, 1 month", 1, 399));
    expect(f).toMatchObject({ regularMode: "monthly", regularOn: "1", dateNext: "31.01.2027", returnUrl: `https://example.test/api/pay/return?order=${month}`, clientEmail: "pay@example.test" });
    const good = cb(month, 399);
    expect(verifyCallback(cfg, good)).toBe(true);
    expect(verifyCallback(cfg, { ...good, amount: 1 })).toBe(false);
    expect((await applyCallback(sql, { ...good, amount: 1 }, now)).what).toBe("ignored");
    expect(await applyCallback(sql, good, now)).toMatchObject({ what: "approved", fresh: true });
    expect(await applyCallback(sql, good, now)).toMatchObject({ what: "approved", fresh: false });
    expect((await accessUntil(sql, uid))!.toISOString().slice(0, 10)).toBe("2027-02-03"); // the next charge and three days in hand
    expect(await accessOf(sql, uid, now, true)).toMatchObject({ plan: "paid", sub: { id: month, status: "active", card: "41****8217" } });
    expect(callbackAnswer(cfg.secret, month, now).status).toBe("accept");
  });

  it("without the merchant password sells the month as one payment", async () => {
    const f = await createOrder(sql, { ...cfg, password: undefined }, uid, "copilot_month", { now });
    expect(f).not.toHaveProperty("regularOn");
    await sql`delete from orders where id = ${String(f.orderReference)}`;
  });

  it("extends access when a renewal arrives under its own number", async () => {
    const at = new Date("2027-01-31T10:30:00Z"), ref = `${month}_WFPREG-1`;
    expect(await applyCallback(sql, cb(ref, 399, "Declined"), at)).toMatchObject({ what: "renewal_declined", fresh: true });
    expect((await subscriptionOf(sql, uid))!.failedAt).toBeTruthy();
    expect(await applyCallback(sql, cb(ref, 399), new Date(+at + DAY))).toMatchObject({ what: "renewed", fresh: true });
    expect(await applyCallback(sql, cb(ref, 399), new Date(+at + DAY))).toMatchObject({ what: "approved", fresh: false });
    const s = await subscriptionOf(sql, uid);
    expect(s).toMatchObject({ failedAt: null, status: "active" });
    expect(s!.nextChargeAt!.toISOString().slice(0, 10)).toBe("2027-02-28");
    expect((await applyCallback(sql, cb("air-unknown_WFPREG-1", 399), at)).what).toBe("ignored");
  });

  it("stops at once, or keeps trying until the bank confirms, and returns money taken meanwhile", async () => {
    const at = new Date("2027-02-10T10:00:00Z"), silent = bank(1), ok = bank();
    expect(await stopSubscription(sql, pay, uid, { now: at, send: silent.send })).toBe("stopping");
    await applyCallback(sql, cb(`${month}_WFPREG-2`, 399), new Date("2027-02-28T10:00:00Z"));
    expect((await refundRequests(sql, { userId: uid }))[0]).toMatchObject({ reason: "charged_after_stop", amount: 399, orderId: `${month}_WFPREG-2` });
    expect((await checkSubscriptions(sql, pay, { now: at, send: ok.send })).stopped).toEqual([month]);
    expect(ok.calls[0]).toEqual(["SUSPEND", month]);
    expect((await accessUntil(sql, uid))!.toISOString().slice(0, 10)).toBe("2027-03-28"); // no spare days: the paid period only
    expect(await resumeSubscription(sql, pay, uid, { now: at, send: ok.send })).toBe(true);
    expect((await subscriptionOf(sql, uid))!.status).toBe("active");
    await stopSubscription(sql, pay, uid, { now: at, send: ok.send });
    expect(await checkSubscriptions(sql, pay, { now: new Date("2027-03-28T09:00:00Z"), send: ok.send })).toMatchObject({ ended: 1 });
    expect(await subscriptionOf(sql, uid)).toBeNull();
  });

  it("knows what can be returned", () => {
    const o = (plan: string, amount: number, first: boolean, currency: "UAH" | "USD" = "UAH") => ({ plan, amount, first, currency, status: "approved", paidAt: now });
    expect(refundable(o("copilot_month", 399, true), new Date(+now + 10 * DAY))).toEqual({ amount: 399, reason: "first_14_days" });
    expect(refundable(o("copilot_month", 399, false), new Date(+now + 10 * DAY))).toBeNull();
    expect(refundable(o("months_3", 899, false), new Date(+now + 20 * DAY))).toEqual({ amount: 500, reason: "found_job" });
    expect(refundable(o("months_3", 899, false), new Date(+now + 40 * DAY))).toEqual({ amount: 101, reason: "found_job" });
    expect(refundable(o("months_3", 45, false, "USD"), new Date(+now + 20 * DAY))).toEqual({ amount: 26, reason: "found_job" });
    expect(refundable(o("months_3", 899, false), new Date(+now + 75 * DAY))).toBeNull();
  });

  it("sends a refund and closes the request", async () => {
    const [r] = await refundRequests(sql, { userId: uid, open: true });
    expect(await payRefund(sql, pay, r!.id, { send: bank(1, { transactionStatus: "Declined", reason: "no money" }).send })).toEqual({ ok: false, note: "no money" });
    expect((await payRefund(sql, pay, r!.id, { send: bank(1100, { transactionStatus: "Refunded" }).send })).ok).toBe(true);
    expect(await refundRequests(sql, { userId: uid, open: true })).toEqual([]);
  });

  it("writes one receipt and sends it once", async () => {
    process.env.SMTP_URL = "smtp://x"; process.env.MAIL_FROM = "a@b.c";
    const a = { what: "approved", orderId: month, userId: uid, fresh: true };
    await mailAfterPayment(sql, a, "https://example.test", 14); await mailAfterPayment(sql, a, "https://example.test", 14);
    const got: { to: string; subject: string; text: string }[] = [];
    expect(await sendWaitingMail(sql, async (m) => { got.push(m); })).toBe(1);
    expect(got[0]).toMatchObject({ to: "pay@example.test", subject: "We received your payment of ₴399" });
    expect((await sql`select body from mails where user_id = ${uid}`)[0]!.body).toBeNull();
    delete process.env.SMTP_URL; delete process.env.MAIL_FROM;
  });

  it("keeps the payment and forgets the person", async () => {
    const other = "3b3c4d5e-6f7a-4b2c-9d3e-4f5a6b7c8d9f";
    await sql`insert into auth.users (id, email) values (${other}, 'gone@example.test')`; await ensureProfile(sql, other);
    const f = await createOrder(sql, cfg, other, "months_3", { now });
    await applyCallback(sql, cb(f.orderReference, 899), now);
    await deleteUserData(sql, other);
    expect((await sql`select user_id, status from orders where id = ${String(f.orderReference)}`)[0]).toEqual({ user_id: null, status: "approved" });
  });
});

describe("data export", () => {
  it("returns every table for one user only", async () => {
    const { exportUserData } = await import("../src/index.js");
    const d = await exportUserData(sql, "2b3c4d5e-6f7a-4b2c-9d3e-4f5a6b7c8d9e");
    expect(d.profile).toBeTruthy();
    expect((d.orders as unknown[]).length).toBe(3);
    expect(Object.keys(d)).toContain("application_events");
  });
});
