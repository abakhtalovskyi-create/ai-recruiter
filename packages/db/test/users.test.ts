import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Sql, deleteLogin, loginOrRegister, migrate } from "../src/index.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_users_${process.pid}_${Date.now()}`;
let admin: Sql, sql: Sql;

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql); // self-hosted default: creates our own auth schema
});
afterAll(async () => {
  await sql?.end();
  await admin?.unsafe(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

it("registers on first login, then checks the password", async () => {
  const a = await loginOrRegister(sql, " Olena@Example.com ", "correct horse");
  expect(a.ok && a.created).toBe(true);
  const b = await loginOrRegister(sql, "olena@example.com", "correct horse");
  expect(b.ok && !b.created && a.ok && b.user.id === a.user.id).toBe(true);
  expect(await loginOrRegister(sql, "olena@example.com", "wrong password")).toEqual({ ok: false, reason: "wrong_password" });
  expect(await loginOrRegister(sql, "new@example.com", "short")).toEqual({ ok: false, reason: "weak_password" });
  const [row] = await sql`select password_hash from auth.users where email = 'olena@example.com'`;
  expect(row!.password_hash).toMatch(/^scrypt\$/);
  expect(row!.password_hash).not.toContain("correct horse");
});

it("locks an email after 8 wrong passwords in 15 minutes", async () => {
  await loginOrRegister(sql, "lock@example.com", "right password");
  for (let i = 0; i < 8; i++) await loginOrRegister(sql, "lock@example.com", "nope nope nope");
  expect(await loginOrRegister(sql, "lock@example.com", "right password")).toEqual({ ok: false, reason: "too_many" });
  const later = new Date(Date.now() + 16 * 60_000);
  expect((await loginOrRegister(sql, "lock@example.com", "right password", later)).ok).toBe(true);
});

it("deletes the login", async () => {
  const a = await loginOrRegister(sql, "bye@example.com", "some password");
  if (!a.ok) throw new Error("setup");
  await deleteLogin(sql, a.user.id);
  const again = await loginOrRegister(sql, "bye@example.com", "another password");
  expect(again.ok && again.created).toBe(true);
});
