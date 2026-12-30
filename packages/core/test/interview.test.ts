import { expect, it } from "vitest";
import { type Job, type ProofProfile, interviewPrep, plural } from "../src/index.js";

it("counts in Ukrainian", () => {
  const f = (n: number) => plural(n, "вакансія", "вакансії", "вакансій");
  expect([1, 2, 5, 11, 12, 21, 22, 111, 0].map(f)).toEqual(["вакансія", "вакансії", "вакансій", "вакансій", "вакансій", "вакансія", "вакансії", "вакансій", "вакансій"]);
});

it("prepares an interview from confirmed facts only", () => {
  const p: ProofProfile = {
    userId: "u", targetRoles: ["Python Developer"], locations: [], workplaces: ["remote"], workAuthorization: ["UA"],
    facts: [
      { id: "a", kind: "achievement", text: "Скоротила імпорт з 2 годин до 15 хвилин на Python", evidence: [], confirmed: true },
      { id: "b", kind: "achievement", text: "Знизила рахунок за AWS на 40%", evidence: [], confirmed: false },
    ],
    skills: [{ key: "python", name: "Python", proof: ["a"] }, { key: "docker", name: "Docker", proof: ["b"] }],
  };
  const job: Job = { id: "x", source: "djinni", board: "djinni", externalId: "1", company: "A", title: "Python Developer", url: "u", locations: [], workplace: "unknown",
    description: "Requirements: Python, Docker, Kubernetes." };
  const r = interviewPrep(p, job);
  expect(r.strong).toEqual([{ skill: "Python", facts: [p.facts[0]!.text] }]);
  expect(r.prepare).toEqual(["Docker"]);
  expect(r.gaps).toEqual(["Kubernetes"]);
  expect(JSON.stringify(r)).not.toContain("40%");
  expect(r.ask).toContain("Яка вилка зарплати на цю позицію?");
});
