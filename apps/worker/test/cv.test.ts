import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { CvExtraction } from "@air/core";
import { type Sql, createCvUpload, ensureProfile, listCvs, loadProfile, migrate, register } from "@air/db";
import { parseWaitingCvs } from "../src/cv.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_cv_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql;
const sample = JSON.parse(readFileSync(new URL("../../../scripts/concierge/sample/extraction.json", import.meta.url), "utf8")) as CvExtraction;

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql);
});
afterAll(async () => {
  await sql?.end();
  await admin?.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

it("turns queued CVs into profiles, and keeps a failed one for another try", async () => {
  const ids: string[] = [];
  for (const [email, text] of [["a@example.com", "bad"], ["b@example.com", "good"]] as const) {
    const r = await register(sql, email, "some password");
    if (!r.ok) throw new Error("setup");
    await ensureProfile(sql, r.user.id);
    await createCvUpload(sql, { userId: r.user.id, fileName: "cv.txt", mime: "text/plain", storagePath: "x", text });
    ids.push(r.user.id);
  }
  const logs: unknown[] = [];
  const extract = async (t: string) => { if (t === "bad") throw new Error("secret line\nof the CV"); return sample; };
  const opts = { log: (...a: unknown[]) => logs.push(a) };
  expect(await parseWaitingCvs(sql, extract, opts)).toEqual({ done: 0, failed: 1 });
  expect(await parseWaitingCvs(sql, extract, opts)).toEqual({ done: 1, failed: 0 });
  expect((await loadProfile(sql, ids[1]!))!.facts.length).toBe(sample.facts.length);
  expect((await listCvs(sql, { userId: ids[0]! }))[0]).toMatchObject({ status: "parsed", attempts: 1 });
  expect(JSON.stringify(logs)).not.toContain("secret line");
});
