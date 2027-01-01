import { expect, it } from "vitest";
import { type Job, type ProofProfile, levelSection, levelView, translator } from "../src/index.js";

const now = new Date("2026-12-25T00:00:00Z");
const p: ProofProfile = { userId: "u", targetRoles: ["Python Developer"], seniority: "mid", yearsExperience: 5, skills: [], facts: [], locations: [], workplaces: ["remote"], workAuthorization: ["UA"] };
const j = (i: number, title: string, years: number): Job => ({
  id: `x:${i}`, source: "djinni", board: "djinni", externalId: String(i), company: "C", title, url: "https://djinni.co/jobs/1/",
  locations: [], workplace: "remote", description: `Python. ${years}+ years of experience.`, publishedAt: "2026-12-20T00:00:00Z",
});

it("counts jobs by level and spots a realistic step up", () => {
  const jobs = [j(1, "Middle Python Developer", 3), j(2, "Middle Python Developer", 3), ...[3, 4, 5, 6].map((i) => j(i, "Senior Python Developer", 4)), j(7, "Senior Java Developer", 2)];
  const v = levelView(p, jobs, now);
  expect(v.byLevel).toEqual([{ level: "mid", jobs: 2, medianYears: 3 }, { level: "senior", jobs: 4, medianYears: 4 }]);
  expect(v.stretch).toEqual({ level: "senior", jobs: 4, medianYears: 4 });
  expect(levelSection(translator("uk"), v).join("\n")).toMatch(/проходиш на senior/);
});

it("names the years gap when most jobs are a level up", () => {
  const jobs = [j(1, "Middle Python Developer", 3), ...[3, 4, 5, 6].map((i) => j(i, "Senior Python Developer", 6))];
  const text = levelSection(translator("uk"), levelView({ ...p, yearsExperience: 4 }, jobs, now)).join("\n");
  expect(text).toMatch(/бракує близько 2 р/);
});
