import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Need, type Width, parseDjinniList } from "@air/core";
import { readFileSync } from "node:fs";
import {
  type Sql, claimGuarantee, doStep, ensureProfile, exportUserData, foundJob, giveGuarantee, journeyOf, migrate, notFound, pauseJourney, promiseFromEnv, promisedIn, refundRequests, refundedByHand,
  saveJobs, saveNeed, startJourney, tooOldForPaddle, viewJourney, whyNoPromise,
} from "../src/index.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_test_path_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql, ids: string[];
const uid = "3c4d5e6f-7a8b-4c2d-9e3f-5a6b7c8d9e0f", DAY = 86_400_000, t0 = new Date("2027-01-04T10:00:00Z"), at = (d: number) => new Date(+t0 + d * DAY);
const need: Need = { why: "stuck", by: 12, hours: 6, open: "near", matters: [], never: "" };
const width: Width = { roles: ["QA"], workplaces: [], countries: ["DE"], cities: [], floor: null, currency: null };
const p = { on: true, ua: false, max: 2 };

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql, { authStub: true });
  const jobs = parseDjinniList(readFileSync(new URL("../../core/test/fixtures/djinni-list.html", import.meta.url), "utf8"));
  // One fixture page is not enough for weeks of applications.
  await saveJobs(sql, Array.from({ length: 20 }, (_, i) => jobs.map((j) => ({ ...j, id: `${j.id}-${i}`, externalId: `${j.externalId}-${i}`, company: `${j.company} ${i}` }))).flat(), t0);
  ids = (await sql`select id from jobs`).map((r) => r.id as string);
  await sql`insert into auth.users (id, email) values (${uid}, 'path@example.test')`;
});
afterAll(async () => { await sql?.end(); await admin?.unsafe(`drop database if exists ${name} with (force)`); await admin?.end(); });
beforeEach(async () => { await sql`delete from orders`; await sql`delete from profiles`; await ensureProfile(sql, uid); next = 0; });

let next = 0;
const send = async (n: number, d: number) => { for (let i = 0; i < n; i++) await sql`insert into applications (user_id, job_id, channel, cv_version, submitted_at, status) values (${uid}, ${ids[next++]!}, 'manual', '[]', ${at(d)}, 'submitted')`; };
const pay = (id: string, from: number, to: number, paidAt = from) => sql`insert into orders (id, user_id, plan, amount, currency, provider, status, paid_at, starts_at, access_until) values (${id}, ${uid}, 'copilot_month', 19, 'USD', 'paddle', 'approved', ${at(paidAt)}, ${at(from)}, ${at(to)})`;
const begin = async (weeks = 4) => { await saveNeed(sql, uid, need); return startJourney(sql, uid, { role: "QA", changed: false, width, weeks, now: t0 }); };

describe("journey", () => {
  it("goes from the talk to weeks with a plan and a date", async () => {
    await saveNeed(sql, uid, need);
    expect(await journeyOf(sql, uid)).toMatchObject({ status: "talk", need: { why: "stuck" } });
    await startJourney(sql, uid, { role: "QA", changed: false, width, weeks: 4, now: t0 });
    const v = (await viewJourney(sql, uid, { now: at(1) }))!;
    expect(v).toMatchObject({ week: { n: 1, target: 5, sent: 0, counts: false }, passed: 0, over: false, score: { needed: 4, spare: 0 } });
    expect(+v.j.dueAt!).toBe(+at(28));
  });

  it("counts a week with five applications and a step, and opens the next by itself", async () => {
    await begin();
    await send(5, 2);
    expect((await viewJourney(sql, uid, { now: at(2) }))!.week!.counts).toBe(false);
    expect(await doStep(sql, uid, 1, "  ", at(2))).toBe(false);
    expect(await doStep(sql, uid, 2, "not yet begun", at(2))).toBe(false);
    expect(await doStep(sql, uid, 1, "Rewrote it", at(2))).toBe(true);
    expect((await viewJourney(sql, uid, { now: at(2) }))!.score.counted).toBe(1);
    const v = (await viewJourney(sql, uid, { now: at(15) }))!;
    expect(v.weeks.map((w) => [w.n, w.counts])).toEqual([[1, true], [2, false], [3, false]]);
    expect(v.weeks[1]!.step).not.toBe(v.weeks[0]!.step);
    expect(v.score.kept).toBe(false);
    expect(await doStep(sql, uid, 1, "too late", at(15))).toBe(false);
  });

  it("asks for fewer when there is less to show, unless the search was made narrower", async () => {
    await begin();
    expect((await viewJourney(sql, uid, { now: at(1), left: 2, width: { ...width, floor: 9000, currency: "USD" } }))!.week!.target).toBe(5);
    expect((await viewJourney(sql, uid, { now: at(1), left: 2, width }))!.week!.target).toBe(2);
    expect((await viewJourney(sql, uid, { now: at(1), left: 50, width }))!.week!.target).toBe(2);
  });

  it("moves the week and the date by a pause, no longer than four weeks in all", async () => {
    await begin();
    expect(await pauseJourney(sql, uid, true, at(3))).toBe(true);
    expect((await viewJourney(sql, uid, { now: at(12) }))!.weeks).toHaveLength(1);
    expect(await pauseJourney(sql, uid, false, at(13))).toBe(true);
    let v = (await viewJourney(sql, uid, { now: at(14) }))!;
    expect(+v.j.dueAt!).toBe(+at(38));
    expect(+v.week!.endsAt).toBe(+at(17));
    expect(await pauseJourney(sql, uid, true, at(14))).toBe(true);
    v = (await viewJourney(sql, uid, { now: at(40) }))!;
    expect(v.j.pausedAt).toBeNull();
    expect(Math.round((+v.j.dueAt! - +t0) / DAY)).toBe(56);
    expect(await pauseJourney(sql, uid, true, at(41))).toBe(false);
  });

  it("ends with a job, and takes it back if the offer fell through", async () => {
    await begin();
    expect(await foundJob(sql, uid, at(9))).toBe(true);
    expect((await journeyOf(sql, uid))!.status).toBe("found");
    expect(await notFound(sql, uid, at(10))).toBe(true);
    expect((await viewJourney(sql, uid, { now: at(10) }))!.week!.n).toBe(2);
  });
});

describe("guarantee", () => {
  const give = (o: Partial<Parameters<typeof giveGuarantee>[2]> = {}) => giveGuarantee(sql, uid, { country: "DE", jobs: 30, weeks: 4, width, now: t0, p, ...o });

  it("is off until every switch is on", () => {
    const env = { GUARANTEE: "1", PAYWALL: "1", PADDLE_API_KEY: "k", PADDLE_WEBHOOK_SECRET: "s", PADDLE_CLIENT_TOKEN: "t", APP_URL: "https://x.test", SELLER_NAME: "n", SELLER_CODE: "1", SELLER_ADDRESS: "a", SUPPORT_EMAIL: "a@b.c" };
    expect(promiseFromEnv({ GUARANTEE: "1" }).on).toBe(false);
    expect(promiseFromEnv({ ...env, GUARANTEE: "" }).on).toBe(false);
    const on = promiseFromEnv(env);
    expect(on).toEqual({ on: true, ua: false, max: 100 });
    expect([promisedIn("DE", on), promisedIn("UA", on), promisedIn(null, on), promisedIn("UA", { ...on, ua: true })]).toEqual([true, false, false, true]);
  });

  it("is not given without a plan, a payment, a market or a free place", async () => {
    expect(await give()).toBe("no_journey");
    await begin();
    expect(await give({ country: "UA" })).toBe("country");
    expect(await give({ jobs: 6 })).toBe("market");
    expect(await give({ p: { ...p, max: 0 } })).toBe("full");
    expect(await give()).toBe("no_access");
    await pay("a", -1, 30);
    expect(await give()).toBeNull();
    expect(await give()).toBe("already");
    expect((await sql`select purpose from consents where user_id = ${uid}`).map((r) => r.purpose)).toEqual(["guarantee_1"]);
  });

  it("returns every payment after the date when the weeks were kept", async () => {
    await begin();
    await pay("old", -60, -30); await pay("a", -1, 15); await pay("b", 15, 45);
    await give();
    for (let w = 0; w < 4; w++) { await viewJourney(sql, uid, { now: at(w * 7 + 1) }); await send(5, w * 7 + 1); expect(await doStep(sql, uid, w + 1, "did it", at(w * 7 + 1))).toBe(true); }
    expect(await claimGuarantee(sql, uid, at(27))).toBe("early");
    expect(await claimGuarantee(sql, uid, at(29))).toBe("ok");
    expect(await claimGuarantee(sql, uid, at(29))).toBe("none");
    const asked = await refundRequests(sql, { userId: uid, open: true });
    expect(asked.map((r) => [r.orderId, r.amount, r.reason]).sort()).toEqual([["a", 19, "guarantee"], ["b", 19, "guarantee"]]);
    expect(await refundedByHand(sql, asked[0]!.id, at(30))).toMatchObject({ ok: true, amount: 19, currency: "USD" });
    expect((await refundedByHand(sql, asked[0]!.id, at(30))).ok).toBe(false);
    expect(await refundRequests(sql, { userId: uid, open: true })).toHaveLength(1);
    expect((await exportUserData(sql, uid)).journey_weeks).toHaveLength(5);
  });

  it("returns nothing when weeks were missed or not paid for", async () => {
    await begin();
    await pay("a", -1, 15);
    await give();
    for (let w = 0; w < 4; w++) { await viewJourney(sql, uid, { now: at(w * 7 + 1) }); await send(5, w * 7 + 1); await doStep(sql, uid, w + 1, "did it", at(w * 7 + 1)); }
    expect((await viewJourney(sql, uid, { now: at(29) }))!.weeks.map((w) => w.counts)).toEqual([true, true, true, false]);
    expect(await claimGuarantee(sql, uid, at(29))).toBe("weeks");
    expect(await refundRequests(sql, { userId: uid })).toHaveLength(0);
  });

  it("keeps covering the same payments after a change of direction", async () => {
    await begin();
    await pay("a", -1, 30);
    await give();
    const j = (await startJourney(sql, uid, { role: "BA", changed: true, width, weeks: 8, now: at(3) }))!;
    expect(j).toMatchObject({ role: "BA", guaranteed: true, termWeeks: 8 });
    expect(+j.coversFrom!).toBe(+t0);
    expect(await whyNoPromise(sql, uid, { country: "DE", jobs: 30, now: at(4), p })).toBe("already");
  });

  it("begins with new payments when too many weeks were missed, and without the promise after the date", async () => {
    await begin();
    await pay("a", -1, 60);
    await give();
    expect(+(await startJourney(sql, uid, { role: "BA", changed: true, width, weeks: 4, now: at(15) }))!.coversFrom!).toBe(+at(15));
    expect((await startJourney(sql, uid, { role: "QA", changed: true, width, weeks: 4, now: at(50) }))!.guaranteed).toBe(false);
  });

  it("knows which payments Paddle can no longer return", () => {
    expect(tooOldForPaddle({ provider: "paddle", paidAt: at(0) }, at(100))).toBe(false);
    expect(tooOldForPaddle({ provider: "paddle", paidAt: at(0) }, at(125))).toBe(true);
    expect(tooOldForPaddle({ provider: "wayforpay", paidAt: at(0) }, at(125))).toBe(false);
  });
});
