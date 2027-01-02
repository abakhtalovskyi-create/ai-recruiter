import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { AnalysisOutput, Need, ProofProfile } from "@air/core";
import { type Sql, analysisOf, askAnalysis, exportUserData, migrate, register, retryAnalysis, saveJobs, saveNeed, saveProfile, saveWays, startJourney, viewJourney } from "@air/db";
import { analyseNext } from "../src/analysis.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres", name = `air_read_${process.pid}_${Date.now()}`, DAY = 86_400_000;
let admin: Sql, sql: Sql, p: ProofProfile;
const need: Need = { why: "stuck", by: 12, hours: 6, open: "near", matters: [], never: "" };
const good: AnalysisOutput = {
  summary: ["The facts are strong."], strengths: [], blockers: [{ title: "The CV is silent", why: "No results in it", fix: "Add one" }], direction: { choice: "stay", role: null, why: "Enough jobs" }, headline: null,
  steps: [{ step: "pay", how: "Decide on the lower figure" }, { step: "lessons", how: "Look at the refusals" }], questions: [],
};

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 3, onnotice: () => {} });
  await migrate(sql);
  const r = await register(sql, "read@example.com", "some password");
  if (!r.ok) throw new Error("setup");
  await saveWays(sql, r.user.id, { locale: "uk" });
  p = { userId: r.user.id, targetRoles: ["Python Developer"], skills: [{ name: "Python", key: "python", proof: ["f1"] }], facts: [{ id: "f1", kind: "role", text: "Python at a shop", evidence: [], confirmed: true }], locations: [], workplaces: [], workAuthorization: ["UA"] };
  p = await saveProfile(sql, p);
  await saveNeed(sql, p.userId, need);
});
afterAll(async () => { await sql?.end(); await admin?.unsafe(`drop database if exists ${name} with (force)`); await admin?.end(); });

it("reads a person once, keeps the result, and leads the plan with it", async () => {
  expect(await askAnalysis(sql, p, need, { first: true })).toBe(true);
  expect(await askAnalysis(sql, p, need, { first: true })).toBe(false);
  // Without jobs there is nothing to compare with, and Claude is not asked.
  expect(await analyseNext(sql, async () => { throw new Error("asked"); })).toBe("failed");
  expect((await analysisOf(sql, p, need)).failed).toBe(true);
  await sql`insert into boards (source, board) values ('greenhouse', 'b')`;
  await saveJobs(sql, [{ id: "greenhouse:b:1", source: "greenhouse", board: "b", externalId: "1", company: "c", title: "Python Developer", url: "https://example.com", locations: ["Ukraine"], workplace: "remote", description: "Python and Docker", publishedAt: new Date().toISOString() }]);
  expect(await retryAnalysis(sql, p.userId)).toBe(true);
  const logs: unknown[] = [];
  expect(await analyseNext(sql, async (x) => { expect(x.locale).toBe("uk"); expect(x.jobs).toHaveLength(1); return { ...good, summary: ["Chance 73%", ...good.summary] }; }, (...a) => logs.push(a))).toBe("done");
  expect(JSON.stringify(logs)).not.toContain("strong");
  const s = await analysisOf(sql, p, need);
  expect(s).toMatchObject({ open: null, done: { stale: false, analysis: { summary: good.summary } } });
  expect(await analyseNext(sql, async () => good)).toBe("none");
  await startJourney(sql, p.userId, { role: "Python Developer", changed: false, width: { roles: [], workplaces: [], countries: [], cities: [], floor: null, currency: null }, weeks: 4 });
  expect((await viewJourney(sql, p.userId))!.week!.step).toBe("pay");
  expect((await exportUserData(sql, p.userId)).analyses).toHaveLength(1);
});

it("is asked again the next day after a change, and in four weeks without one", async () => {
  const changed = { ...need, hours: 10 as const }, on = (d: number) => new Date(Date.now() + d * DAY);
  expect((await analysisOf(sql, p, changed)).done!.stale).toBe(true);
  expect(await askAnalysis(sql, p, changed)).toBe(false);
  expect(await askAnalysis(sql, p, need, { now: on(3) })).toBe(false);
  expect(await askAnalysis(sql, p, changed, { now: on(1.1) })).toBe(true);
  // A model error goes back to the queue and the old read stays on the page.
  expect(await analyseNext(sql, async () => { throw new Error("down\nprivate"); })).toBe("failed");
  expect(await analysisOf(sql, p, changed)).toMatchObject({ done: { stale: true }, failed: false });
  const [r] = await sql`select error, status from analyses order by created_at desc limit 1`;
  expect(r).toMatchObject({ status: "waiting", error: "Error: down" });
});
