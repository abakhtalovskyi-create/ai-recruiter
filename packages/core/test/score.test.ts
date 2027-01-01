import { describe, expect, it } from "vitest";
import { checkLines, diagnose, extractSkills, ghostScore, greenhouse, lever, ashby, match, requiredAndNice, seniorityFromTitle, yearsAsked } from "../src/index.js";
import type { Job, ProofProfile } from "../src/index.js";
import { fakeFetch, fixture } from "./helpers.js";

const now = new Date("2026-12-24T12:00:00Z");

const profile: ProofProfile = {
  userId: "u1",
  targetRoles: ["Software Engineer", "Backend Engineer"],
  seniority: "senior",
  yearsExperience: 7,
  skills: [
    { name: "TypeScript", key: "typescript", years: 6, proof: ["f-ts"] },
    { name: "Node.js", key: "node", years: 6, proof: ["f-ts"] },
    { name: "PostgreSQL", key: "postgres", years: 5, proof: [] },
    { name: "AWS", key: "aws", years: 4, proof: ["f-aws"] },
    { name: "Python", key: "python", years: 3, proof: [] },
    { name: "Docker", key: "docker", proof: [] },
  ],
  facts: [
    { id: "f-ts", kind: "achievement", text: "Rebuilt the billing API in TypeScript and Node.js, cutting p95 latency by 40%", evidence: [{ type: "cv", ref: "cv#3" }], confirmed: true },
    { id: "f-aws", kind: "achievement", text: "Moved 12 services to AWS ECS", evidence: [{ type: "cv", ref: "cv#4" }], confirmed: true },
    { id: "f-draft", kind: "achievement", text: "Led a team of 8", evidence: [{ type: "user_answer", ref: "chat#1" }], confirmed: false },
  ],
  locations: ["Kyiv, Ukraine"],
  workplaces: ["remote"],
  workAuthorization: ["UA", "PL"],
};

async function allJobs(): Promise<Job[]> {
  const f = fakeFetch({ "boards/acme": fixture("greenhouse.json"), "postings/globex": fixture("lever.json"), "job-board/initech": fixture("ashby.json") });
  return [
    ...(await greenhouse({ board: "acme" }, f)),
    ...(await lever({ board: "globex" }, f)),
    ...(await ashby({ board: "initech" }, f)),
  ];
}

describe("skills", () => {
  it("finds canonical skills and handles ambiguous short names", () => {
    expect(extractSkills("Strong TypeScript, Node.js and PostgreSQL on AWS")).toEqual(["aws", "node", "postgres", "typescript"]);
    expect(extractSkills("Kafka, Go")).toEqual(["go", "kafka"]);
    expect(extractSkills("You will go to market with us")).toEqual([]);
    expect(extractSkills("C# and .NET, C++")).toEqual(["cpp", "csharp"]);
    expect(extractSkills("Own our GTM strategy and experimentation culture")).toEqual([]);
    expect(extractSkills("GTM, GA4")).toEqual(["ga4", "gtm"]);
  });
  it("splits required and nice-to-have", () => {
    const r = requiredAndNice("Must: Python, Docker.\nNice to have: Kafka, Python");
    expect(r).toEqual({ required: ["docker", "python"], nice: ["kafka"] });
  });
  it("reads seniority and asked years", () => {
    expect(seniorityFromTitle("Senior Software Engineer, Payments")).toBe("senior");
    expect(seniorityFromTitle("Staff Frontend Engineer")).toBe("staff");
    expect(seniorityFromTitle("Software Engineer II")).toBe("mid");
    expect(yearsAsked("5+ years of software engineering experience")).toBe(5);
    expect(yearsAsked("3-5 years experience")).toBe(3);
  });
});

describe("ghost score", () => {
  it("rates a fresh, paid, detailed posting low and an old talent-pool one high", async () => {
    const [real, ghost] = await allJobs();
    expect(ghostScore(real!, { now }).band).toBe("low");
    const g = ghostScore(ghost!, { now, repostCount: 2 });
    expect(g.band).toBe("high");
    expect(g.signals.map((s) => s.code)).toEqual(["age_90", "reposted", "evergreen", "no_salary_where_required", "thin_description"]);
  });
});

describe("match", () => {
  it("scores the remote US role but blocks on work authorisation", async () => {
    const [acme] = await allJobs();
    const m = match(profile, acme!);
    expect(m.matched).toEqual(["aws", "distributed", "docker", "node", "postgres", "typescript"].filter((k) => profile.skills.some((s) => s.key === k)));
    expect(m.missing).toEqual(["distributed"]);
    expect(m.unproven).toEqual(["docker", "postgres"]);
    expect(m.blockers).toEqual([{ kind: "country", places: ["US"] }]);
  });

  it("accepts the EU remote role for someone allowed to work in Poland", async () => {
    const jobs = await allJobs();
    const m = match(profile, jobs[2]!);
    expect(m.eligible).toBe(true);
    expect(m.missing).toEqual(["django", "fastapi", "kubernetes", "redis"]);
    expect(m.score).toBeGreaterThan(30);
    expect(m.score).toBeLessThan(70);
  });

  it("blocks hybrid and far-off level", async () => {
    const jobs = await allJobs();
    const m = match({ ...profile, targetRoles: ["Frontend Engineer"], seniority: "mid" }, jobs[3]!);
    expect(m.blockers).toContainEqual({ kind: "format", asks: "hybrid" });
    expect(m.blockers.some((b) => b.kind === "level" && b.asks === "staff")).toBe(true);
  });
});

describe("diagnostic", () => {
  it("summarises the market for the profile", async () => {
    const d = diagnose({ ...profile, workAuthorization: ["UA", "PL", "US"] }, await allJobs(), { now, strongAt: 60 });
    expect(d.scanned).toBe(3); // the June talent-pool posting is outside the 30-day window
    expect(d.eligible).toBe(2);
    expect(d.best[0]!.job.id).toBe("greenhouse:acme:4011");
    expect(d.topGaps[0]).toEqual({ skill: "distributed", jobs: 1 });
    expect(d.proveNext.map((p) => p.skill)).toContain("postgres");
    expect(d.salary).toBeUndefined(); // fewer than 5 salaries: we do not guess
  });
});

describe("fact ledger", () => {
  it("blocks uncited lines, unconfirmed facts, invented numbers and skills", () => {
    const issues = checkLines(profile, [
      { text: "Cut p95 latency of the billing API by 40% with TypeScript", factIds: ["f-ts"] },
      { text: "Cut latency by 60%", factIds: ["f-ts"] },
      { text: "Led a team of 8", factIds: ["f-draft"] },
      { text: "Expert in Kubernetes", factIds: ["f-aws"] },
      { text: "Great communicator", factIds: [] },
    ]);
    expect(issues.map((i) => [i.line, i.code])).toEqual([
      [1, "number_not_in_facts"],
      [2, "unconfirmed_fact"],
      [2, "number_not_in_facts"],
      [3, "skill_not_in_profile"],
      [4, "no_citation"],
    ]);
  });
});
