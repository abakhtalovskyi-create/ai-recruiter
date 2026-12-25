import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type CvExtraction, parseDjinniList, toProfile } from "@air/core";
import {
  type Sql, closeStale, confirmFacts, deleteUserData, ensureProfile, jobsNeedingDetails,
  loadProfile, migrate, openJobs, saveDetail, saveJobs, saveProfile,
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
  const cfg = { account: "test_merch", secret: "flk3409refn54t54t*FNJRET", domain: "example.test", serviceUrl: "https://example.test/api/pay/wayforpay", returnUrl: "https://example.test/app" };
  it("creates a signed order, accepts only a valid callback, extends access once", async () => {
    const { createOrder, verifyCallback, applyCallback, accessUntil, callbackAnswer } = await import("../src/index.js");
    const { createHmac } = await import("node:crypto");
    await sql`insert into auth.users (id) values (${uid})`;
    await ensureProfile(sql, uid);
    const now = new Date("2026-12-25T12:00:00Z");
    const f = await createOrder(sql, cfg, uid, "copilot_month", now);
    const expect1 = createHmac("md5", cfg.secret).update(`test_merch;example.test;${f.orderReference};${f.orderDate};399;UAH;AI-рекрутер, місяць;1;399`).digest("hex");
    expect(f.merchantSignature).toBe(expect1);
    const sign = (c: Record<string, unknown>) => createHmac("md5", cfg.secret).update([c.merchantAccount, c.orderReference, c.amount, c.currency, c.authCode, c.cardPan, c.transactionStatus, c.reasonCode].join(";")).digest("hex");
    const cb = { merchantAccount: "test_merch", orderReference: String(f.orderReference), amount: 399, currency: "UAH", authCode: "541963", cardPan: "41****8217", transactionStatus: "Approved", reasonCode: 1100, merchantSignature: "" };
    cb.merchantSignature = sign(cb);
    expect(verifyCallback(cfg, cb)).toBe(true);
    expect(verifyCallback(cfg, { ...cb, amount: 1 })).toBe(false);
    expect(await applyCallback(sql, { ...cb, amount: 1 }, now)).toBe("ignored");
    expect(await applyCallback(sql, cb, now)).toBe("approved");
    expect(await applyCallback(sql, cb, now)).toBe("approved");
    expect((await accessUntil(sql, uid))!.toISOString()).toBe("2027-01-24T12:00:00.000Z");
    expect(callbackAnswer(cfg.secret, cb.orderReference, now).status).toBe("accept");
  });
});

describe("data export", () => {
  it("returns every table for one user only", async () => {
    const { exportUserData } = await import("../src/index.js");
    const d = await exportUserData(sql, "2b3c4d5e-6f7a-4b2c-9d3e-4f5a6b7c8d9e");
    expect(d.profile).toBeTruthy();
    expect((d.orders as unknown[]).length).toBe(1);
    expect(Object.keys(d)).toContain("application_events");
  });
});
