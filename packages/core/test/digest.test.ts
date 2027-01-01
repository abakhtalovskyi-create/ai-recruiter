import { describe, expect, it } from "vitest";
import { type Job, type ProofProfile, digestCard, digestIntro, pickDigest, translator } from "../src/index.js";

const now = new Date("2026-12-25T07:00:00Z");
const p: ProofProfile = {
  userId: "u", targetRoles: ["Python Developer"], seniority: "mid", yearsExperience: 4,
  skills: [{ key: "python", name: "Python", proof: ["f1"] }, { key: "django", name: "Django", proof: ["f1"] }, { key: "postgresql", name: "PostgreSQL", proof: ["f1"] }],
  facts: [{ id: "f1", kind: "achievement", text: "Built a Django API", evidence: [], confirmed: true }],
  locations: ["Kyiv"], workplaces: ["remote"], workAuthorization: ["UA"], englishLevel: "B2",
};
const job = (id: string, over: Partial<Job> = {}): Job => ({
  id, source: "djinni", board: "djinni", externalId: id, company: `Co ${id}`, title: "Middle Python Developer",
  url: `https://djinni.co/jobs/${id}/`, locations: ["Ukraine"], workplace: "remote",
  description: "We need Python, Django and PostgreSQL. Middle level, 3+ years.",
  publishedAt: "2026-12-24T10:00:00Z", firstSeenAt: "2026-12-24T10:00:00Z", ...over,
});

const t = translator("uk");

describe("daily digest", () => {
  it("skips shown, stale, ineligible and likely-ghost jobs", () => {
    const jobs = [
      job("1"),
      job("2"),
      job("3", { firstSeenAt: "2026-12-01T00:00:00Z", publishedAt: "2026-12-01T00:00:00Z" }),
      job("4", { title: "Senior Java Developer", description: "Java, Spring" }),
      job("5", { workplace: "onsite" }),
    ];
    const got = pickDigest(p, jobs, { now, shown: new Set(["2"]) });
    expect(got.map((x) => x.job.id)).toEqual(["1"]);
  });

  it("puts recruiters who answer ahead of those who don't", () => {
    const jobs = [job("slow", { signals: { responseActivity: "Low" } }), job("fast", { signals: { responseActivity: "Very high" } })];
    expect(pickDigest(p, jobs, { now, shown: new Set() }).map((x) => x.job.id)).toEqual(["fast", "slow"]);
  });

  it("formats a safe Telegram card", () => {
    const [x] = pickDigest(p, [job("9", { company: "<b>Evil</b> & Co", signals: { applications30d: 40, responseActivity: "High" } })], { now, shown: new Set() });
    const card = digestCard(t, x!);
    expect(card).toContain("&lt;b&gt;Evil&lt;/b&gt; &amp; Co");
    expect(card).toContain("рекрутер відповідає активно");
    expect(card).toContain('href="https://djinni.co/jobs/9/"');
    expect(digestIntro(t, 0)).toMatch(/немає/);
    expect(digestIntro(t, 3)).toMatch(/3 вакансії/);
  });
});

import { learnPreferences, preferenceAdjust } from "../src/index.js";

describe("learning from decisions", () => {
  const prefs = learnPreferences([
    { job: { company: "Evil Corp", title: "Python Developer", workplace: "remote" }, decision: "skip", reason: "company" },
    { job: { company: "A", title: "Senior Python Developer", workplace: "remote" }, decision: "skip", reason: "level" },
    { job: { company: "B", title: "Python Data Engineer", workplace: "remote" }, decision: "skip", reason: "role" },
    { job: { company: "C", title: "Backend Python Developer", workplace: "remote" }, decision: "apply" },
  ]);
  it("never shows a skipped company again", () => {
    expect(preferenceAdjust(prefs, { company: "evil corp", title: "Python Developer" })).toBeNull();
    expect(pickDigest(p, [job("1", { company: "Evil Corp" }), job("2")], { now, shown: new Set(), prefs }).map((x) => x.job.id)).toEqual(["2"]);
  });
  it("pushes down skipped levels and role words, pulls up applied ones", () => {
    expect(preferenceAdjust(prefs, { company: "X", title: "Senior Python Developer" })!).toBeLessThan(preferenceAdjust(prefs, { company: "X", title: "Backend Python Developer" })!);
    expect(preferenceAdjust(prefs, { company: "X", title: "Data Engineer" })!).toBeLessThan(0);
  });
});
