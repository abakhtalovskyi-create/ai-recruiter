import { describe, expect, it } from "vitest";
import { djinni, dou, ghostScore, match, parseDjinniDetail, parseDjinniList, parseDouTitle } from "../src/index.js";
import type { ProofProfile } from "../src/index.js";
import { fakeFetch, raw } from "./helpers.js";

const now = new Date("2026-12-24T12:00:00Z");

describe("djinni", () => {
  it("reads JSON-LD postings and card facts from a list page", () => {
    const [a, b] = parseDjinniList(raw("djinni-list.html"));
    expect(a).toMatchObject({
      id: "djinni:djinni:807388",
      company: "Seeking Alpha",
      workplace: "remote",
      locations: ["Poland", "Ukraine"],
      department: "Python",
      signals: { monthsExperience: 60, englishLevel: "B2", salaryBand: 4, confirmedHires: true, agency: false },
    });
    expect(a!.salary).toBeUndefined();
    expect(b).toMatchObject({
      workplace: "onsite",
      locations: ["Kyiv, Ukraine"],
      salary: { min: 42000, max: 54000, currency: "USD", period: "year" },
      signals: { englishLevel: "B1", agency: true, confirmedHires: false },
    });
    expect(b!.description).toBe("Middle Python Developer & Django. 3+ years of experience.");
  });

  it("reads publish date and view/application counts from a job page", () => {
    expect(parseDjinniDetail(raw("djinni-job.html"), now)).toEqual({
      publishedAt: "2026-11-17T00:00:00.000Z",
      views30d: 1264, applications30d: 5, viewsTotal: 1311, applicationsTotal: 14,
    });
    expect(parseDjinniDetail("Published 17 November", new Date("2027-01-05T00:00:00Z")).publishedAt).toBe("2026-11-17T00:00:00.000Z");
  });

  it("crawls pages and enriches with details", async () => {
    const f = fakeFetch({ "jobs/?primary_keyword=Python&page=2": "<html></html>", "jobs/?primary_keyword=Python": raw("djinni-list.html"), "jobs/807388": raw("djinni-job.html"), "jobs/863001": 404 });
    const jobs = await djinni({ primaryKeyword: "Python", pages: 3, details: true, delayMs: 0, now }, f);
    expect(f.calls).toEqual([
      "https://djinni.co/jobs/?primary_keyword=Python",
      "https://djinni.co/jobs/?primary_keyword=Python&page=2",
      "https://djinni.co/jobs/807388-senior-python-ai-engineer-rag-llm-search/",
      "https://djinni.co/jobs/863001-middle-python-developer/",
    ]);
    expect(jobs[0]!.publishedAt).toBe("2026-11-17T00:00:00.000Z");
    expect(jobs[0]!.signals?.applications30d).toBe(5);
    // A job raised for weeks gets the bump signal, offset by confirmed hires.
    expect(ghostScore(jobs[0]!, { now }).signals.map((s) => s.code)).toEqual(["age_30", "thin_description", "bumped", "confirmed_hires"]);
  });
});

describe("dou", () => {
  it("splits title, company, cities, remote and monthly salary", () => {
    expect(parseDouTitle("Python Software Engineer (Odoo) в MacPaw, Київ, за кордоном, віддалено")).toEqual({
      title: "Python Software Engineer (Odoo)", company: "MacPaw", cities: ["Київ"], abroad: true, remote: true, salary: undefined,
    });
    expect(parseDouTitle("Інженер-програміст в 13 бригада НГУ «Хартія», $560–2800").salary).toEqual({ min: 560, max: 2800 });
  });

  it("parses the category feed", async () => {
    const jobs = await dou({ category: "Python" }, fakeFetch({ "feeds/?category=Python": raw("dou-python.xml") }));
    expect(jobs.map((j) => [j.externalId, j.workplace, j.locations])).toEqual([
      ["370001", "onsite", ["Київ, Ukraine"]],
      ["370002", "hybrid", ["Київ, Ukraine", "Abroad", "Remote"]],
      ["370003", "unknown", []],
    ]);
    expect(jobs[2]!.salary).toEqual({ min: 6720, max: 33600, currency: "USD", period: "year" });
    expect(jobs[0]!.url).toBe("https://jobs.dou.ua/companies/ajax-systems/vacancies/370001/");
  });
});

describe("matching a Ukrainian candidate", () => {
  const ua: ProofProfile = {
    userId: "ua", targetRoles: ["Python Developer", "Python Engineer"], seniority: "mid", yearsExperience: 4,
    skills: [{ name: "Python", key: "python", proof: [] }, { name: "Django", key: "django", proof: [] }, { name: "PostgreSQL", key: "postgres", proof: [] }],
    facts: [], locations: ["Київ"], workplaces: ["remote", "hybrid", "onsite"], workAuthorization: ["UA"],
  };
  it("treats Ukrainian city names as Ukraine and reads 'Middle' as mid", async () => {
    const jobs = await dou({ category: "Python" }, fakeFetch({ feeds: raw("dou-python.xml") }));
    const m = match(ua, jobs[0]!);
    expect(m.blockers).toEqual([]);
    expect(m.matched).toEqual(["django", "postgres", "python"]);
  });
});

describe("djinni detail, young posting", () => {
  it("reads the unlabelled stats line and recruiter responsiveness", () => {
    const html = `<div id="job-publication-info"><div><span class="font-weight-500">Published 22 December</span></div><div class="fs-5"><div><span class="text-nowrap">244 views</span><span class="middot"> · </span><span class="text-nowrap">48 applications</span></div><div> Response activity: <span class="fw-medium text-success">Very high</span></div><div data-bs-toggle="tooltip" title="11:42 24.12.2026" > <span class="dot bg-success"></span> Last responded 5 hours ago </div></div></div>`;
    expect(parseDjinniDetail(html, now)).toEqual({
      publishedAt: "2026-12-22T00:00:00.000Z", viewsTotal: 244, applicationsTotal: 48, views30d: 244, applications30d: 48,
      responseActivity: "Very high", lastRespondedAt: "2026-12-24T11:42:00.000Z",
    });
  });
});

describe("Ukrainian candidate edge cases", () => {
  it("treats Product Manager as a role, not a people-manager level", async () => {
    const { seniorityFromTitle } = await import("../src/index.js");
    expect(seniorityFromTitle("Product Manager")).toBeUndefined();
    expect(seniorityFromTitle("Engineering Manager")).toBe("manager");
    expect(seniorityFromTitle("Strong Middle Python Developer")).toBe("mid");
  });
  it("lets a Ukrainian apply where the board says Europe, but not Poland-only", () => {
    const p: ProofProfile = { userId: "x", targetRoles: ["Python Developer"], skills: [], facts: [], locations: [], workplaces: [], workAuthorization: ["UA"] };
    const base = { id: "j", source: "djinni" as const, board: "djinni", externalId: "1", company: "C", title: "Python Developer", url: "u", workplace: "remote" as const, description: "Python" };
    expect(match(p, { ...base, locations: ["Europe"] }).blockers).toEqual([]);
    expect(match(p, { ...base, locations: ["Poland"] }).blockers).toEqual(["Потрібне право на роботу: PL"]);
  });
});

describe("role families", () => {
  it("does not offer QA jobs to a developer or developer jobs to QA", () => {
    const dev: ProofProfile = { userId: "d", targetRoles: ["Python Engineer"], skills: [], facts: [], locations: [], workplaces: [], workAuthorization: ["UA"] };
    const qa: ProofProfile = { ...dev, targetRoles: ["QA Automation Engineer"] };
    const job = (title: string) => ({ id: title, source: "djinni" as const, board: "djinni", externalId: "1", company: "C", title, url: "u", locations: [], workplace: "remote" as const, description: "" });
    expect(match(dev, job("Middle Python AQA Engineer")).blockers).toContain("Роль не з твого списку цілей");
    expect(match(dev, job("Senior Python Engineer")).blockers).toEqual([]);
    expect(match(qa, job("QA Automation Engineer (Python)")).blockers).toEqual([]);
  });
});
