import { describe, expect, it } from "vitest";
import { type Job, type ProofProfile, digestCard, digestIntro, pickDigest } from "../src/index.js";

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
    const card = digestCard(x!);
    expect(card).toContain("&lt;b&gt;Evil&lt;/b&gt; &amp; Co");
    expect(card).toContain("рекрутер відповідає активно");
    expect(card).toContain('href="https://djinni.co/jobs/9/"');
    expect(digestIntro(0)).toMatch(/немає/);
    expect(digestIntro(3)).toMatch(/3 вакансії/);
  });
});
