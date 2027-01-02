import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { doubt, quickRead, skillSpans } from "../src/index.js";

const cv = readFileSync(new URL("../../../scripts/concierge/sample/cv.txt", import.meta.url), "utf8");

describe("quick reading of a CV", () => {
  it("suggests a role, English and skills without a model", () => {
    const r = quickRead("Олена К.\nSenior Python Developer\nPython, Django, PostgreSQL\nАнглійська: B2");
    expect(r).toMatchObject({ roles: ["Python Developer"], seniority: "senior", english: "B2" });
    expect(r.skills).toEqual(expect.arrayContaining(["python", "django", "postgres"]));
    expect(quickRead("Люблю каву")).toEqual({ roles: [], seniority: undefined, english: undefined, skills: [] });
    expect(quickRead(cv).skills.length).toBeGreaterThan(3);
  });
  it("puts the title under the name before roles met further down", () => {
    const r = quickRead("Jane D.\nCEO / COO / Operations Director\nEmail: j@x.io\n" + "Ran a company of 60 people.\n".repeat(15) + "Product Owner, Account Manager, Product Owner for a B2B platform");
    expect(r.roles).toEqual(["CEO", "COO"]);
    expect(r.seniority).toBe("director");
    expect(quickRead("Іван\nОпераційний директор").roles).toEqual(["Операційний директор"]);
  });
  it("finds the places to highlight, in order and without overlaps", () => {
    const t = "Python і Django REST Framework, знову Python", s = skillSpans(t);
    expect(s.filter((x) => x.key === "python").map((x) => t.slice(x.start, x.end))).toEqual(["Python", "Python"]);
    s.slice(1).forEach((x, i) => expect(x.start).toBeGreaterThanOrEqual(s[i]!.end));
  });
  it("doubts a fact whose quote or number is not in the CV", () => {
    const text = "Скоротила імпорт з 2 годин до 15 хвилин";
    const f = (t: string, ref: string) => ({ text: t, evidence: [{ type: "cv" as const, ref }] });
    expect(doubt(f("Імпорт став 15 хвилин", "скоротила імпорт  з 2 годин"), text)).toBeNull();
    expect(doubt(f("Імпорт став у 8 разів швидшим", "Скоротила імпорт"), text)).toBe("number");
    expect(doubt(f("Керувала командою", "Керувала командою"), text)).toBe("quote");
    expect(doubt({ text: "Своє 99", evidence: [{ type: "user_answer", ref: "" }] }, text)).toBeNull();
  });
});
