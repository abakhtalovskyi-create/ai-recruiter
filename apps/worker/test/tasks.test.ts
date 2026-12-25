import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Fetch } from "@air/core";
import { type Sql, migrate, openJobs } from "@air/db";
import { crawlDjinni, enrichDjinni } from "../src/tasks.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_worker_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql;
const raw = (f: string) => readFileSync(new URL(`../../../packages/core/test/fixtures/${f}`, import.meta.url), "utf8");

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql, { authStub: true });
  await sql`update crawl_queries set active = (query in ('Python', 'QA'))`;
});
afterAll(async () => {
  await sql?.end();
  await admin?.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

/** Page 1 of every keyword is the fixture, later pages are empty; job pages are the detail fixture. */
function site(opts: { down?: boolean } = {}): Fetch & { calls: string[] } {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const ok = (body: string) => ({ ok: true, status: 200, json: async () => ({}), text: async () => body });
    if (opts.down) return { ok: false, status: 503, json: async () => ({}), text: async () => "" };
    if (url.includes("/jobs/?")) return ok(url.includes("page=") ? "<html></html>" : raw("djinni-list.html"));
    return ok(raw("djinni-job.html"));
  }) as Fetch & { calls: string[] };
  f.calls = calls;
  return f;
}

const t0 = new Date("2026-12-20T05:00:00Z");

it("crawls every active keyword, logs runs and dedupes across keywords", async () => {
  const r = await crawlDjinni(sql, { fetch: site(), delayMs: 0, now: () => t0 });
  expect(r.failed).toEqual([]);
  expect(r.inserted).toBeGreaterThan(0);
  expect(r.seen).toBe(2 * r.inserted); // same fixture under both keywords
  const runs = await sql`select board, seen, error from crawl_runs order by id`;
  expect(runs.map((x) => x.board)).toEqual(["Python", "QA"]);
});

it("enriches jobs with views and applications", async () => {
  const r = await enrichDjinni(sql, { fetch: site(), delayMs: 0, now: () => t0 });
  expect(r.done).toBeGreaterThan(0);
  const jobs = await openJobs(sql, { now: t0 });
  expect(jobs.some((j) => j.signals?.views30d != null || j.signals?.responseActivity)).toBe(true);
});

it("does not close jobs when the whole crawl fails", async () => {
  const later = new Date(t0.getTime() + 10 * 86_400_000);
  const r = await crawlDjinni(sql, { fetch: site({ down: true }), delayMs: 0, now: () => later });
  expect(r.failed).toEqual(["Python", "QA"]);
  expect(r.closed).toBe(0);
  expect((await sql`select count(*)::int as n from jobs where closed_at is null`)[0]!.n).toBeGreaterThan(0);
});

it("crawls Jooble with the partner key", async () => {
  const { crawlJooble } = await import("../src/tasks.js");
  await sql`update crawl_queries set active = (query = 'python developer') where source = 'jooble'`;
  const body = JSON.parse(raw("jooble-ua.json"));
  const r = await crawlJooble(sql, { fetch: site(), key: "K", delayMs: 0, now: () => t0, post: async (_u, b) => ({ ok: true, status: 200, json: async () => ((b as { page: string }).page === "1" ? body : { jobs: [] }) }) });
  expect(r.inserted).toBe(2);
});
