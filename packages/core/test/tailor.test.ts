import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { type CvExtraction, type Job, checkLines, guardDraft, templateDraft, toProfile } from "../src/index.js";

const x = JSON.parse(readFileSync(new URL("../../../scripts/concierge/sample/extraction.json", import.meta.url), "utf8")) as CvExtraction;
const p = toProfile("u", x, { workAuthorization: ["UA"] });
p.facts = p.facts.map((f) => ({ ...f, confirmed: true }));
const job: Job = {
  id: "djinni:djinni:1", source: "djinni", board: "djinni", externalId: "1", company: "Acme", title: "Python Developer",
  url: "https://djinni.co/jobs/1/", locations: [], workplace: "remote",
  description: "We are looking for a Python developer with Django, PostgreSQL, Celery and Redis. 3+ years of experience.",
};

it("template draft only quotes confirmed facts and passes the ledger", () => {
  const d = templateDraft(p, job);
  expect(d.language).toBe("uk"); // facts are Ukrainian, quoted verbatim
  expect(d.cvLines.length).toBeGreaterThanOrEqual(3);
  expect(checkLines(p, d.cvLines)).toEqual([]);
  expect(checkLines(p, d.message.slice(1, -1))).toEqual([]);
  expect(d.cvLines[0]!.text).toMatch(/Celery|Django|PostgreSQL/); // most relevant first
});

it("guard drops a line with an invented number or unknown fact, keeps greeting and closing", () => {
  const f = p.facts.find((ff) => /40 000/.test(ff.text))!;
  const d = guardDraft(p, {
    language: "uk", headline: "Python developer",
    cv_lines: [
      { text: f.text, fact_ids: [f.id] },
      { text: "API обслуговує 90 000 замовлень на місяць", fact_ids: [f.id] },
      { text: "Керувала командою", fact_ids: ["nope"] },
    ],
    message: [{ text: "Добрий день!", fact_ids: [] }, { text: "Маю досвід з Kubernetes", fact_ids: [f.id] }, { text: "Дякую!", fact_ids: [] }],
  });
  expect(d.cvLines.map((l) => l.text)).toEqual([f.text]);
  expect(d.message.map((l) => l.text)).toEqual(["Добрий день!", "Дякую!"]);
  expect(d.dropped.map((x) => x.issues[0])).toEqual(["number_not_in_facts", "unknown_fact", "skill_not_in_profile"]);
});
