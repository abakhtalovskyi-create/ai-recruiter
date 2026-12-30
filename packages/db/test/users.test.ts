import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type CvExtraction } from "@air/core";
import {
  type Sql, accessUntil, applyExtraction, changePassword, claimCv, confirmFacts, createCvUpload, createReset, cvFailed, decide, decisionMap, deleteLogin,
  ensureProfile, giftAccess, listCvs, listJobs, listOrders, listQueries, listUsers, loadProfile, login, migrate, overview, register, requestTask,
  requeueStuckCvs, resetValid, retryCv, saveJobs, savePreferences, saveQuery, sessionAccount, setAdmin, setBlocked, sourceHealth, takeTasks, useReset,
} from "../src/index.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_users_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql;
const extraction = JSON.parse(readFileSync(new URL("../../../scripts/concierge/sample/extraction.json", import.meta.url), "utf8")) as CvExtraction;

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 4, onnotice: () => {} });
  await migrate(sql);
});
afterAll(async () => {
  await sql?.end();
  await admin?.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

async function user(email: string, pw = "some password") {
  const r = await register(sql, email, pw);
  if (!r.ok) throw new Error(r.reason);
  await ensureProfile(sql, r.user.id);
  return r.user;
}

describe("accounts", () => {
  it("registers once and logs in with the password only", async () => {
    const a = await register(sql, " Olena@Example.com ", "correct horse");
    expect(a.ok).toBe(true);
    expect(await register(sql, "olena@example.com", "another one")).toEqual({ ok: false, reason: "taken" });
    const b = await login(sql, "OLENA@example.com", "correct horse");
    expect(a.ok && b.ok && a.user.id === b.user.id).toBe(true);
    expect(await login(sql, "olena@example.com", "wrong password")).toEqual({ ok: false, reason: "wrong_password" });
    // An unknown email looks exactly like a wrong password.
    expect(await login(sql, "nobody@example.com", "wrong password")).toEqual({ ok: false, reason: "wrong_password" });
    expect(await register(sql, "new@example.com", "short")).toEqual({ ok: false, reason: "weak_password" });
    const [row] = await sql`select password_hash from auth.users where email = 'olena@example.com'`;
    expect(row!.password_hash).toMatch(/^scrypt\$/);
  });

  it("locks an email after 8 wrong passwords, for 15 minutes", async () => {
    await user("lock@example.com", "right password");
    for (let i = 0; i < 8; i++) await login(sql, "lock@example.com", "nope nope nope");
    expect(await login(sql, "lock@example.com", "right password")).toEqual({ ok: false, reason: "too_many" });
    expect((await login(sql, "lock@example.com", "right password", { now: new Date(Date.now() + 16 * 60_000) })).ok).toBe(true);
  });

  it("limits one address across many emails, without touching others", async () => {
    for (let i = 0; i < 40; i++) await sql`insert into login_attempts (email, ip) values (${`x${i}@example.com`}, '10.0.0.1')`;
    await user("ip@example.com", "right password");
    expect(await login(sql, "ip@example.com", "right password", { ip: "10.0.0.1" })).toEqual({ ok: false, reason: "too_many" });
    expect((await login(sql, "ip@example.com", "right password", { ip: "10.0.0.2" })).ok).toBe(true);
    for (let i = 0; i < 10; i++) expect((await register(sql, `r${i}@example.com`, "right password", { ip: "10.0.0.3" })).ok).toBe(true);
    expect(await register(sql, "r10@example.com", "right password", { ip: "10.0.0.3" })).toEqual({ ok: false, reason: "too_many" });
  });

  it("ends sessions on password change, block and delete", async () => {
    const u = await user("s@example.com", "first password");
    expect(await sessionAccount(sql, u.id, u.version)).toMatchObject({ email: "s@example.com", isAdmin: false });
    expect(await changePassword(sql, u.id, "bad password", "second password")).toEqual({ ok: false, reason: "wrong_password" });
    const c = await changePassword(sql, u.id, "first password", "second password");
    if (!c.ok) throw new Error("change");
    expect(await sessionAccount(sql, u.id, u.version)).toBeUndefined();
    expect(await sessionAccount(sql, u.id, c.version)).toBeDefined();
    await setBlocked(sql, u.id, true);
    expect(await sessionAccount(sql, u.id, c.version)).toBeUndefined();
    expect(await login(sql, "s@example.com", "second password")).toEqual({ ok: false, reason: "blocked" });
    await setBlocked(sql, u.id, false);
    await deleteLogin(sql, u.id);
    expect(await sessionAccount(sql, u.id, c.version)).toBeUndefined();
    expect((await register(sql, "s@example.com", "another password")).ok).toBe(true);
  });

  it("resets a password with a link that works once and expires", async () => {
    const u = await user("reset@example.com", "old password");
    const old = await createReset(sql, u.id);
    const t = await createReset(sql, u.id);
    expect(await resetValid(sql, old)).toBe(false); // a new link replaces the old one
    expect(await useReset(sql, t, "short")).toEqual({ ok: false, reason: "weak_password" });
    expect(await resetValid(sql, t, new Date(Date.now() + 25 * 3_600_000))).toBe(false);
    expect((await useReset(sql, t, "brand new password")).ok).toBe(true);
    expect(await useReset(sql, t, "brand new password 2")).toEqual({ ok: false, reason: "expired" });
    expect(await login(sql, "reset@example.com", "old password")).toEqual({ ok: false, reason: "wrong_password" });
    expect((await login(sql, "reset@example.com", "brand new password")).ok).toBe(true);
  });
});

describe("cv queue", () => {
  const upload = (userId: string, text = "cv text") => createCvUpload(sql, { userId, fileName: "cv.txt", mime: "text/plain", storagePath: `${userId}/x`, text });

  it("hands each CV to one worker, retries with a pause, then gives up", async () => {
    const u = await user("q@example.com");
    const id = await upload(u.id);
    const [a, b] = await Promise.all([claimCv(sql), claimCv(sql)]);
    expect([a?.id, b?.id].filter(Boolean)).toEqual([id]);
    let now = new Date();
    await cvFailed(sql, id, 1, "boom");
    expect(await claimCv(sql, now)).toBeUndefined();
    for (const n of [2, 3]) {
      now = new Date(now.getTime() + 5 * 60_000);
      expect((await claimCv(sql, now))?.attempts).toBe(n);
      await cvFailed(sql, id, n, "boom");
    }
    expect((await listCvs(sql)).find((c) => c.id === id)).toMatchObject({ status: "failed", error: "boom" });
    expect(await claimCv(sql, new Date(now.getTime() + 3_600_000))).toBeUndefined();
    expect(await retryCv(sql, id)).toBe(true);
    expect((await claimCv(sql))?.id).toBe(id);
    expect(await requeueStuckCvs(sql)).toBe(1);
    expect((await claimCv(sql))?.id).toBe(id);
    await applyExtraction(sql, id, extraction);
  });

  it("keeps confirmed facts and search preferences when a new CV arrives", async () => {
    const u = await user("again@example.com");
    await applyExtraction(sql, await upload(u.id), extraction);
    const p = (await loadProfile(sql, u.id))!;
    expect(p.facts.every((f) => !f.confirmed)).toBe(true);
    await confirmFacts(sql, u.id, [p.facts[0]!.id]);
    await savePreferences(sql, u.id, { ...p, targetRoles: ["Backend Developer"], workplaces: ["remote"], salaryFloor: { amount: 36000, currency: "USD" } });
    await applyExtraction(sql, await upload(u.id), extraction);
    const q = (await loadProfile(sql, u.id))!;
    expect(q.facts.filter((f) => f.confirmed).map((f) => f.text)).toEqual([p.facts[0]!.text]);
    expect(q).toMatchObject({ targetRoles: ["Backend Developer"], workplaces: ["remote"], salaryFloor: { amount: 36000 } });
  });

  it("lets the newest CV win when an older one is parsed later", async () => {
    const u = await user("race@example.com");
    const older = await upload(u.id);
    await sql`update cv_uploads set created_at = now() - interval '1 hour' where id = ${older}`;
    await applyExtraction(sql, await upload(u.id), { ...extraction, headline: "New one" });
    await applyExtraction(sql, older, { ...extraction, headline: "Old one" });
    expect((await loadProfile(sql, u.id))!.headline).toBe("New one");
  });
});

describe("admin", () => {
  it("grants the role only to existing accounts and never blocks an admin", async () => {
    const u = await user("boss@example.com");
    expect(await setAdmin(sql, "missing@example.com", true)).toBeUndefined();
    expect(await setAdmin(sql, "Boss@example.com", true)).toBe(u.id);
    await setBlocked(sql, u.id, true);
    expect(await sessionAccount(sql, u.id, 1)).toMatchObject({ isAdmin: true });
  });

  it("gives free access on top of what is left, without counting it as revenue", async () => {
    const u = await user("gift@example.com");
    const now = new Date();
    await giftAccess(sql, u.id, 10, now);
    await giftAccess(sql, u.id, 5, new Date(now.getTime() + 1000));
    expect(Math.round(((await accessUntil(sql, u.id))!.getTime() - now.getTime()) / 86_400_000)).toBe(15);
    expect(await overview(sql)).toMatchObject({ revenue30d: 0, paying: 0 });
    expect((await listOrders(sql, { userId: u.id })).map((o) => o.plan)).toEqual(["gift", "gift"]);
  });

  it("searches users without treating % as a wildcard", async () => {
    expect((await listUsers(sql, { q: "gift@" })).rows).toHaveLength(1);
    expect((await listUsers(sql, { q: "%" })).total).toBe(0);
    expect((await listUsers(sql)).total).toBeGreaterThan(5);
  });

  it("shows jobs, queries and source health, and queues a crawl once", async () => {
    await saveJobs(sql, [{ id: "djinni:djinni:1", source: "djinni", board: "djinni", externalId: "1", company: "Acme", title: "Python Developer", url: "https://djinni.co/jobs/1", locations: [], workplace: "remote", description: "Python" }]);
    expect((await listJobs(sql, { q: "acme" })).rows[0]).toMatchObject({ company: "Acme", closed: false });
    expect((await listJobs(sql, { closed: true })).total).toBe(0);
    await saveQuery(sql, { source: "djinni", query: "Rust", pages: 99, active: true });
    await saveQuery(sql, { source: "nope", query: "x", pages: 1, active: true });
    expect((await listQueries(sql)).find((q) => q.query === "Rust")).toMatchObject({ pages: 20, active: true });
    expect((await sourceHealth(sql)).find((s) => s.source === "djinni")).toMatchObject({ open: 1, lastOk: null });
    expect(await requestTask(sql, "crawl_djinni")).toBe(true);
    expect(await requestTask(sql, "crawl_djinni")).toBe(false);
    expect(await takeTasks(sql)).toEqual(["crawl_djinni"]);
    expect(await takeTasks(sql)).toEqual([]);
  });

  it("records a skip or save for a job that was never in a digest", async () => {
    const u = await user("pick@example.com");
    const m = { jobId: "djinni:djinni:1", score: 70, eligible: true, blockers: [], matched: [], missing: [], unproven: [], reasons: [] };
    await decide(sql, u.id, m, "skip", "level");
    expect((await decisionMap(sql, u.id)).get(m.jobId)).toEqual({ decision: "skip", reason: "level" });
    await decide(sql, u.id, m, null);
    expect((await decisionMap(sql, u.id)).size).toBe(0);
  });
});
