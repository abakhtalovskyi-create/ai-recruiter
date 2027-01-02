import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseDjinniList } from "@air/core";
import { readFileSync } from "node:fs";
import { MAX_FRIENDS, type Sql, addFriend, enoughResults, ensureProfile, exportUserData, friendsOf, migrate, ourReplies, removeFriend, results, saveJobs, setAsked } from "../src/index.js";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";
const name = `air_test_people_${process.pid}_${Date.now()}`, DAY = 86_400_000, now = new Date("2027-04-01T10:00:00Z"), ago = (d: number) => new Date(+now - d * DAY);
const id = (n: number) => `3c4d5e6f-7a8b-4c2d-9e3f-${String(n).padStart(12, "0")}`, me = id(1), other = id(2);
let admin: Sql, sql: Sql, job: { id: string; company: string };

beforeAll(async () => {
  admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(ADMIN); u.pathname = `/${name}`;
  sql = postgres(u.toString(), { max: 2, onnotice: () => {} });
  await migrate(sql, { authStub: true });
  await saveJobs(sql, parseDjinniList(readFileSync(new URL("../../core/test/fixtures/djinni-list.html", import.meta.url), "utf8")), ago(60));
  [job] = await sql<{ id: string; company: string }[]>`select id, company from jobs where company is not null order by id limit 1` as never;
  for (let i = 1; i <= 30; i++) await sql`insert into auth.users (id, email) values (${id(i)}, ${`p${i}@example.test`})`;
});
afterAll(async () => { await sql?.end(); await admin?.unsafe(`drop database if exists ${name} with (force)`); await admin?.end(); });
beforeEach(async () => { await sql`delete from profiles`; await sql`update auth.users set is_admin = false`; for (let i = 1; i <= 30; i++) await ensureProfile(sql, id(i)); });

describe("people the person knows", () => {
  it("keeps a person once, and only for the one who wrote them down", async () => {
    expect(await addFriend(sql, me, { name: "  Ira  K ", company: "Acme", from: "studied" })).toBe("ok");
    expect(await addFriend(sql, me, { name: "ira k", company: "ACME" })).toBe("ok");
    expect(await addFriend(sql, me, { name: "", company: "Acme" })).toBe("bad");
    expect(await addFriend(sql, me, { name: "Ira", company: " , " })).toBe("bad");
    const [f, ...rest] = await friendsOf(sql, me);
    expect(rest).toEqual([]); expect(f).toMatchObject({ name: "Ira K", company: "Acme", from: "studied", status: "new" });
    expect(await friendsOf(sql, other)).toEqual([]);
    expect(await setAsked(sql, other, f!.id, "asked")).toBe(false);
    expect(await removeFriend(sql, other, f!.id)).toBe(false);
    expect(await removeFriend(sql, me, "nonsense")).toBe(false);
    expect((await exportUserData(sql, me)).acquaintances).toHaveLength(1);
    expect(await removeFriend(sql, me, f!.id)).toBe(true);
  });

  it("remembers the day and the job of asking", async () => {
    await addFriend(sql, me, { name: "Ira", company: job.company });
    const f = async () => (await friendsOf(sql, me))[0]!, { id: fid } = await f();
    await setAsked(sql, me, fid, "asked", job.id, ago(5));
    expect(await f()).toMatchObject({ status: "asked", askedAt: ago(5), jobId: job.id });
    await setAsked(sql, me, fid, "helped", undefined, now);
    expect(await f()).toMatchObject({ status: "helped", askedAt: ago(5), jobId: job.id });
    await setAsked(sql, me, fid, "asked", "no-such-job", now);
    expect(await f()).toMatchObject({ jobId: job.id });
    await setAsked(sql, me, fid, "new");
    expect(await f()).toMatchObject({ status: "new", askedAt: null, jobId: null });
  });

  it("stops at a sensible number", async () => {
    await sql`insert into acquaintances (user_id, name, company, known_from) select ${me}, 'P' || n, 'Acme', 'met' from generate_series(1, ${MAX_FRIENDS}) n`;
    expect(await addFriend(sql, me, { name: "One more", company: "Acme" })).toBe("full");
  });
});

describe("open results", () => {
  const plan = (n: number, status: string, began: number, due: number, ended: number | null = null, paused: number | null = null) =>
    sql`insert into journeys (user_id, status, need, role, term_weeks, started_at, due_at, ended_at, paused_at) values (${id(n)}, ${status}, '{}', 'QA', 12, ${ago(began)}, ${ago(due)}, ${ended == null ? null : ago(ended)}, ${paused == null ? null : ago(paused)})`;

  it("counts bad news as openly as good", async () => {
    await plan(1, "found", 50, -30, 22);           // four weeks
    await plan(2, "active", 100, 10);              // the date came
    await plan(3, "active", 10, -70);              // on the way
    await plan(4, "active", 100, 10, null, 20);    // paused before the date
    await plan(5, "found", 50, -30, 22);
    await sql`update auth.users set is_admin = true where id = ${id(5)}`;
    const r = await results(sql, now);
    expect(r).toMatchObject({ started: 4, found: 1, late: 1, going: 2, returned: 0, weeks: 4 });
    expect(enoughResults(r)).toBe(false);
    expect(enoughResults({ ...r, found: 12, late: 8 })).toBe(true);
  });
  it("is empty without people", async () => expect(await results(sql, now)).toEqual({ started: 0, found: 0, late: 0, going: 0, returned: 0, weeks: null }));
});

describe("how a company answers our people", () => {
  const apply = (n: number, status: string, d = 30) => sql`insert into applications (user_id, job_id, channel, cv_version, submitted_at, status) values (${id(n)}, ${job.id}, 'manual', '[]', ${ago(d)}, ${status})`;

  it("speaks from five people on, and not about those who mark nothing or applied lately", async () => {
    for (const n of [1, 2, 3, 4]) await apply(n, "screen");
    await apply(5, "submitted");                    // never marked an answer
    await apply(6, "rejected", 3);                  // too fresh
    expect(await ourReplies(sql, job.company, now)).toBeNull();
    await apply(7, "rejected");
    expect(await ourReplies(sql, job.company.toUpperCase(), now)).toEqual({ people: 5, answered: 5 });
  });
});
