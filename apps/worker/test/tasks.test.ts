import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Fetch } from "@air/core";
import { type Sql, migrate, openJobs } from "@air/db";
import { crawlBoards, crawlDjinni, crawlFeeds, enrichDjinni } from "../src/tasks.js";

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

it("reads company boards: keeps digital jobs that are not forgotten, closes what is gone", async () => {
  await sql`update boards set active = false`;
  await sql`insert into boards (source, board, company) values ('ashby', 'acme', 'Acme'), ('ashby', 'gone', null) on conflict do nothing`;
  const at = new Date("2026-12-20T10:00:00Z");
  const post = (id: string, title: string, publishedAt = "2026-12-15T10:00:00Z") => ({ id, title, publishedAt, location: "Lisbon, Portugal", jobUrl: `https://jobs.ashbyhq.com/acme/${id}`, descriptionPlain: "TypeScript, React" });
  const fetch = (...jobs: unknown[]) => async (url: string) => (url.includes("gone") ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => ({ jobs }) }) as never;
  const r = await crawlBoards(sql, { fetch: fetch(post("1", "Frontend Engineer"), post("2", "Barista"), post("3", "QA Engineer", "2026-05-01T10:00:00Z"), post("4", "Product Designer")), delayMs: 0, now: () => at });
  expect(r).toMatchObject({ boards: 1, seen: 2, inserted: 2, failed: ["ashby:gone"] });
  expect((await sql`select last_error from boards where board = 'gone'`)[0]!.last_error).toContain("404");
  const again = await crawlBoards(sql, { fetch: fetch(post("1", "Frontend Engineer")), delayMs: 0, now: () => at });
  expect(again).toMatchObject({ seen: 1, inserted: 0, closed: 1 });
  expect((await sql`select id from jobs where board = 'acme' and closed_at is null`).map((x) => x.id)).toEqual(["ashby:acme:1"]);
});

it("reads job sites with open feeds: a failing site stops nobody, expired and unseen jobs close", async () => {
  const at = new Date("2027-01-02T10:00:00Z"), sec = (d: string) => Date.parse(d) / 1000;
  const h = (n: number, title: string, expiry = "2027-02-01") => ({ title, companyName: `Hi ${n}`, guid: `h${n}`, applicationLink: `https://himalayas.app/j/${n}`, pubDate: sec("2026-12-30"), expiryDate: sec(expiry), locationRestrictions: [] });
  const fetch = (jobs: unknown[]) => async (url: string) => (url.includes("remoteok") ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => ({ jobs: url.includes("page=1") ? jobs : [] }) }) as never;
  const run = (jobs: unknown[], now: Date) => crawlFeeds(sql, { fetch: fetch(jobs), feeds: ["himalayas", "remoteok"], delayMs: 0, now: () => now });
  // The same job answers every query and is counted once.
  expect(await run([h(1, "Frontend Engineer"), h(2, "QA Engineer", "2027-01-05"), h(3, "Nurse"), h(4, "Data Analyst", "2027-01-01")], at)).toEqual({ seen: 2, inserted: 2, closed: 0, failed: ["remoteok"] });
  expect((await run([h(1, "Frontend Engineer")], new Date("2027-01-06T10:00:00Z"))).closed).toBe(1);
  expect((await run([h(5, "Backend Developer")], new Date("2027-01-15T10:00:00Z"))).closed).toBe(1);
  expect((await sql`select id from jobs where source = 'himalayas' and closed_at is null`).map((x) => x.id)).toEqual(["himalayas:himalayas:h5"]);
  expect((await sql`select error from crawl_runs where source = 'remoteok' limit 1`)[0]!.error).toContain("503");
});
