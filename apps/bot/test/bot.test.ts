import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type CvExtraction, type Job, toProfile } from "@air/core";
import { type Sql, confirmFacts, ensureProfile, linkToken, loadProfile, migrate, readLinkToken, saveJobs, saveProfile } from "@air/db";
import type { Call } from "../src/api.js";
import { handleUpdate } from "../src/handlers.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_bot_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql;
const uid = "0b6c7c1e-2f7d-4a8e-9a51-3d2c1b0a9f87";
const secret = "test-secret-test-secret-test-secret";
const now = new Date("2026-12-25T07:00:00Z");

const sent: { method: string; params: Record<string, unknown> }[] = [];
const tg: Call = async (method, params = {}) => { sent.push({ method, params }); return true as never; };
const ctx = () => ({ sql, tg, secret, appUrl: "https://example.test", now: () => now });

const job = (id: string, title: string, desc: string): Job => ({
  id: `djinni:djinni:${id}`, source: "djinni", board: "djinni", externalId: id, company: `Company ${id}`, title,
  url: `https://djinni.co/jobs/${id}/`, locations: ["Ukraine"], workplace: "remote", description: desc,
  publishedAt: "2026-12-24T10:00:00Z", signals: { responseActivity: "High", applications30d: 40 },
});

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql, { authStub: true });
  await sql`insert into auth.users (id, locale, tz) values (${uid}, 'uk', 'Europe/Kyiv')`;
  await ensureProfile(sql, uid);
  const x = JSON.parse(readFileSync(new URL("../../../scripts/concierge/sample/extraction.json", import.meta.url), "utf8")) as CvExtraction;
  await saveProfile(sql, toProfile(uid, x, { workAuthorization: ["UA"], workplaces: ["remote", "hybrid"] }));
  await confirmFacts(sql, uid, (await loadProfile(sql, uid))!.facts.map((f) => f.id));
  await saveJobs(sql, [
    job("100", "Middle Python Developer", "Python, Django, Django REST Framework, PostgreSQL, Celery, Redis, Docker. 3+ years. English B1."),
    job("101", "Python Backend Developer", "Python, Django, PostgreSQL, Docker. 2+ years of experience."),
    job("102", "Senior iOS Developer", "Swift, UIKit, 5+ years."),
  ], new Date("2026-12-24T10:00:00Z"));
});
afterAll(async () => {
  await sql?.end();
  await admin?.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

it("link tokens round-trip and reject tampering", () => {
  const t = linkToken(uid, secret);
  expect(t.length).toBeLessThanOrEqual(64);
  expect(readLinkToken(t, secret)).toBe(uid);
  expect(readLinkToken(t, "other-secret-other-secret-other")).toBeNull();
  expect(readLinkToken(t.slice(0, -2) + "AA", secret)).toBeNull();
});

it("/start with a token links the chat and sends the first digest", async () => {
  sent.length = 0;
  await handleUpdate(ctx(), { update_id: 1, message: { message_id: 1, chat: { id: 555, type: "private" }, text: `/start ${linkToken(uid, secret)}` } });
  const [p] = await sql`select telegram_chat_id from profiles where user_id = ${uid}`;
  expect(Number(p!.telegram_chat_id)).toBe(555);
  const cards = sent.filter((s) => s.params.parse_mode === "HTML");
  expect(cards.map((c) => c.params.text as string).join("\n")).toContain("Python");
  expect(cards.every((c) => !(c.params.text as string).includes("iOS"))).toBe(true);
  const shown = await sql`select job_id from matches where user_id = ${uid} and shown_at is not null`;
  expect(shown.length).toBe(cards.length);
});

it("does not show the same jobs twice", async () => {
  sent.length = 0;
  await handleUpdate(ctx(), { update_id: 2, message: { message_id: 2, chat: { id: 555, type: "private" }, text: "/digest" } });
  expect(sent.filter((s) => s.params.parse_mode === "HTML")).toHaveLength(0);
  expect(sent[0]!.params.text).toMatch(/немає/);
});

it("records Apply / Not for me", async () => {
  sent.length = 0;
  await handleUpdate(ctx(), { update_id: 3, callback_query: { id: "q", data: "a:djinni:djinni:100", message: { message_id: 9, chat: { id: 555 } } } });
  const [m] = await sql`select decision from matches where user_id = ${uid} and job_id = 'djinni:djinni:100'`;
  expect(m!.decision).toBe("apply");
  expect(sent.map((s) => s.method)).toEqual(["answerCallbackQuery", "editMessageReplyMarkup", "sendMessage"]);
  expect(sent[2]!.params.text).toContain("/app/jobs/djinni%3Adjinni%3A100");
});

it("ignores unlinked chats, asks why on skip, and /stop unlinks", async () => {
  sent.length = 0;
  await handleUpdate(ctx(), { update_id: 4, callback_query: { id: "q2", data: "s:djinni:djinni:101", message: { message_id: 9, chat: { id: 999 } } } });
  expect((await sql`select decision from matches where job_id = 'djinni:djinni:101'`)[0]!.decision).toBeNull();
  // From the linked chat: skip asks why, the reason is saved.
  await handleUpdate(ctx(), { update_id: 41, callback_query: { id: "q3", data: "s:djinni:djinni:101", message: { message_id: 10, chat: { id: 555 } } } });
  await handleUpdate(ctx(), { update_id: 42, callback_query: { id: "q4", data: "r:company:djinni:djinni:101", message: { message_id: 10, chat: { id: 555 } } } });
  const [m] = await sql`select decision, skip_reason from matches where job_id = 'djinni:djinni:101'`;
  expect([m!.decision, m!.skip_reason]).toEqual(["skip", "company"]);
  await handleUpdate(ctx(), { update_id: 5, message: { message_id: 3, chat: { id: 555, type: "private" }, text: "/stop" } });
  expect((await sql`select telegram_chat_id from profiles where user_id = ${uid}`)[0]!.telegram_chat_id).toBeNull();
});

it("nudges about a silent application and takes the status from a button", async () => {
  const { markApplied } = await import("@air/db");
  const { sendReminders } = await import("../src/reminders.js");
  await handleUpdate(ctx(), { update_id: 6, message: { message_id: 4, chat: { id: 555, type: "private" }, text: `/start ${linkToken(uid, secret)}` } });
  const appId = await markApplied(sql, uid, "djinni:djinni:100", "djinni", now);
  sent.length = 0;
  const r = await sendReminders(sql, tg, new Date(now.getTime() + 8 * 86_400_000));
  expect(r.sent).toBe(1);
  expect(sent[0]!.params.text).toMatch(/8 днів тому/);
  await handleUpdate({ ...ctx(), now: () => new Date(now.getTime() + 8 * 86_400_000) }, { update_id: 7, callback_query: { id: "q9", data: `st:interview:${appId}`, message: { message_id: 11, chat: { id: 555 } } } });
  expect((await sql`select status from applications where id = ${appId}`)[0]!.status).toBe("interview");
});

it("writes to each person at nine in the morning where they live, in their language", async () => {
  const { recipientsNow } = await import("../src/digest.js");
  const at = (h: string) => recipientsNow(sql, new Date(`2026-12-28T${h}:00:00Z`));
  expect(await at("07")).toMatchObject([{ userId: uid, locale: "uk" }]); // nine in Kyiv
  expect(await at("14")).toEqual([]);
  await sql`update auth.users set tz = 'America/New_York', locale = null where id = ${uid}`;
  expect(await at("07")).toEqual([]);
  expect(await at("14")).toMatchObject([{ userId: uid, locale: "en" }]);
  sent.length = 0;
  await handleUpdate(ctx(), { update_id: 8, message: { message_id: 5, chat: { id: 555, type: "private" }, text: "/help" } });
  expect(sent[0]!.params.text).toMatch(/^I send you new jobs/);
  await sql`update auth.users set tz = 'Europe/Kyiv', locale = 'uk' where id = ${uid}`;
});

it("sends a weekly coach message and stores the week", async () => {
  const { sendWeeklyCoach } = await import("../src/coach.js");
  sent.length = 0;
  const r = await sendWeeklyCoach(sql, tg, new Date(now.getTime() + 3 * 86_400_000));
  expect(r.sent).toBe(1);
  expect(sent[0]!.params.text).toMatch(/Тижневий підсумок/);
  expect((await sql`select count(*)::int as n from coach_weeks where user_id = ${uid}`)[0]!.n).toBe(1);
});
