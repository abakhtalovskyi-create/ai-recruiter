import { describe, expect, it } from "vitest";
import { type Job, MARKET_ENOUGH, type Need, type ProofProfile, STEPS, type StepKey, type Width, marketOf, needAdvice, neighbours, narrower, nextStep, readNeed, score, stageOf, termWeeks, translator, weekCounts, weekTarget } from "../src/index.js";
const job = (o: Partial<Job>): Job => ({ id: "j", source: "greenhouse", board: "b", externalId: "1", company: "c", title: "", url: "", applyUrl: "", locations: [], workplace: "remote", description: "", ...o });
const profile = (o: Partial<ProofProfile>): ProofProfile => ({ userId: "u", targetRoles: [], skills: [], facts: [], locations: [], workplaces: [], workAuthorization: ["UA"], ...o });

const t = translator("en");

describe("term", () => {
  it("depends on the occupation, the level, the country and a change of direction", () => {
    expect(termWeeks("Data Analyst", { country: "UA" })).toBe(12);
    expect(termWeeks("Recruiter", { country: "UA" })).toBe(12);
    expect(termWeeks("HR Manager", { country: "UA" })).toBe(22);
    expect(termWeeks("Python Developer", { country: "UA" })).toBe(22);
    expect(termWeeks("UI/UX Designer", { country: "UA" })).toBe(30);
    expect(termWeeks("Python Developer", { country: "UA", seniority: "director" })).toBe(42);
    expect(termWeeks("Python Developer", { country: "DE", changed: true })).toBe(34);
  });
  it("counts a week only with its applications and its step", () => {
    expect(weekCounts({ sent: 5, target: 5, step: true })).toBe(true);
    expect(weekCounts({ sent: 4, target: 5, step: true })).toBe(false);
    expect(weekCounts({ sent: 9, target: 5, step: false })).toBe(false);
    expect(weekTarget(1, 2)).toBe(3);
    expect(weekTarget(0, 90)).toBe(5);
  });
  it("lets a fifth of the weeks go", () => {
    expect(score(0, 0, 22)).toEqual({ counted: 0, needed: 18, spare: 4, kept: true });
    expect(score(6, 10, 22)).toMatchObject({ spare: 0, kept: true });
    expect(score(5, 10, 22)).toMatchObject({ spare: 0, kept: false });
    expect(score(10, 12, 15).needed).toBe(12);
  });
  it("sees when the search was made narrower", () => {
    const a: Width = { roles: ["QA"], workplaces: ["remote", "hybrid"], countries: ["UA"], cities: [], floor: 1000, currency: "USD" };
    expect(narrower(a, a)).toBe(false);
    expect(narrower(a, { ...a, roles: ["QA", "BA"], workplaces: [], floor: 800 })).toBe(false);
    expect(narrower(a, { ...a, workplaces: ["remote"] })).toBe(true);
    expect(narrower(a, { ...a, cities: ["Kyiv"] })).toBe(true);
    expect(narrower(a, { ...a, floor: 1500 })).toBe(true);
  });
});

describe("directions", () => {
  const many = (n: number, title: string, description: string) => Array.from({ length: n }, (_, i) => job({ id: `${title}${i}`, company: `c${i}`, title, description }));
  const now = new Date("2026-12-20T00:00:00Z");
  it("finds the occupation where the same skills are wanted and says what is missing", () => {
    const fresh = (js: ReturnType<typeof many>) => js.map((j) => ({ ...j, publishedAt: "2026-12-15T00:00:00Z" }));
    const jobs = fresh([...many(2, "Python Developer", "Requirements: Python, Django, PostgreSQL"), ...many(8, "Data Engineer", "Requirements: Python, PostgreSQL, Airflow"), ...many(8, "UI/UX Designer", "Requirements: Figma")]);
    const r = neighbours(profile({ targetRoles: ["Python Developer"], skills: ["python", "django", "postgres"].map((key) => ({ key, name: key, proof: [] })), seniority: "senior" }), jobs, now);
    expect(r.own.jobs).toBe(2);
    expect(r.others.map((d) => d.role)).toEqual(["Data Engineer"]);
    expect(r.others[0]!.lacks[0]!.skill).toBe("airflow");
  });
  it("names the market", () => { expect([0, 5, MARKET_ENOUGH].map(marketOf)).toEqual(["empty", "narrow", "enough"]); });
});

describe("need", () => {
  it("takes only known answers", () => {
    expect(readNeed({ why: "toString" })).toBeNull();
    expect(readNeed({ why: "lost", by: "4", hours: "3", open: "any", matters: ["money", "money", "x"], never: "  no   calls " })).toEqual({ why: "lost", by: 4, hours: 3, open: "any", matters: ["money"], never: "no calls" });
  });
  it("says what follows from them", () => {
    const n: Need = { why: "lost", by: 4, hours: 3, open: "near", matters: [], never: "" };
    const a = needAdvice(t, n, { market: "narrow", weeks: 22, canWiden: true });
    expect(a).toHaveLength(4);
    expect(a[3]).toContain("about 2 precise applications");
    expect(needAdvice(t, { ...n, why: "stuck", by: 0, hours: 10 }, { market: "enough", weeks: 22, canWiden: false })).toEqual([]);
  });
});

describe("steps", () => {
  it("answers the bottleneck first, never repeats until all is done, then goes round", () => {
    expect(nextStep([], { bottleneck: "no_interviews" })).toBe("story");
    expect(nextStep([], { urgent: true })).toBe("people");
    const done: StepKey[] = [];
    for (let i = 0; i < 9; i++) done.push(nextStep(done));
    expect(new Set(done).size).toBe(9);
    const more = [nextStep(done), nextStep([...done, nextStep(done)])];
    expect(more[0]).not.toBe(more[1]);
    for (const k of more) expect(STEPS[k]).toBeTruthy();
  });
  it("knows the stage", () => {
    const x = { need: true, started: true, cv: true, sent: 3, talks: 0, offers: 0, found: false };
    expect(stageOf(x)).toBe("search");
    expect(stageOf({ ...x, talks: 1 })).toBe("talks");
    expect(stageOf({ ...x, started: false })).toBe("direction");
    expect(stageOf({ ...x, found: true })).toBe("start");
  });
});
