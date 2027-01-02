import { describe, expect, it } from "vitest";
import { type Job, type ProofProfile, ROLE_CHOICES, extractSkills, jobAsks, match, parseDjinniDetail, roleRead, titleFits } from "../src/index.js";

const job = (title: string, description = "", department?: string): Job => ({ id: `t:${title}:${description.length}`, source: "djinni", board: "djinni", externalId: "1", company: "X", title, url: "https://djinni.co/jobs/1/", locations: [], workplace: "remote", description, department });
const fits = (role: string, title: string, skills: string[] = [], description = "", department?: string) => titleFits({ targetRoles: [role], skills: skills.map((key) => ({ key, name: key, proof: [] })) }, job(title, description, department));

describe("roles", () => {
  it("understands short and Ukrainian names", () => {
    for (const [role, title] of [
      ["QA", "Middle Manual QA Engineer"], ["Тестувальник", "Junior QA Engineer (Python)"], ["тестувальниця", "Trainee Test Engineer"], ["HR", "Junior People Partner"], ["Рекрутер", "In-House Recruiter (US Telecom Market)"],
      ["PM", "Senior Project Manager"], ["Проєктний менеджер", "Project Manager (RnD)"], ["Продакт", "Head of Product"], ["SMM", "SMM Manager/Copywriter"], ["Маркетолог", "Marketing Manager"], ["Дизайнер", "UI/UX Designer"],
      ["Графічний дизайнер", "Design Lead (Graphic)"], ["Менеджер з продажу", "B2B Sales Manager"], ["Go", "Middle Golang Developer"], ["C#", "Senior .NET Engineer"], ["Python розробник", "Middle Python Developer (FastAPI / AWS)"], ["Бізнес-аналітик", "Middle Business Analyst"],
    ] as const) expect(fits(role, title), `${role} -> ${title}`).toBe(true);
  });

  it("finds work for people who run companies", () => {
    for (const [role, title] of [["COO", "Operations Director"], ["Operations Director", "Head of Operations"], ["Операційний директор", "Chief Operating Officer"], ["CEO", "Managing Director"]] as const) expect(fits(role, title), `${role} -> ${title}`).toBe(true);
    for (const [role, title] of [["COO", "Sales Operations Manager"], ["COO", "Product Owner"], ["CEO", "Executive Assistant to the CEO"], ["CEO", "Sales Manager"]] as const) expect(fits(role, title), `${role} -> ${title}`).toBe(false);
  });

  it("does not let a general word bring other professions", () => {
    for (const [role, title] of [
      ["QA Engineer", "Linux Infrastructure Engineer"], ["QA", "Python Developer"], ["Go Developer", "C# Developer"], ["HR Manager", "Project Manager"], ["Python Developer", "Python AQA Engineer"], ["Project Manager", "Product Marketing Manager"],
      ["SMM", "SEO Specialist"], ["Manual QA", "Automation QA Engineer (Java)"], ["Graphic Designer", "Game Sound Designer"], ["Дизайнер", "Game Sound Designer"], ["Java Developer", "JavaScript Developer"], ["Frontend Developer", "Senior Back-End (Node.js) Engineer"],
      ["Software Engineer", "Electrical Engineer"], ["Менеджер", "Project Manager"], ["Marketing Manager", "Head of Finance"], ["Project Manager", "QA Engineer (project manager tools)"],
    ] as const) expect(fits(role, title), `${role} -> ${title}`).toBe(false);
  });

  it("uses the category, the requirements and the person's skills when the title names no technology", () => {
    expect(fits("Python Developer", "Senior Software Engineer", [], "", "Python")).toBe(true);
    expect(fits("Python Developer", "Backend Developer", [], "Experience with Java and Spring Boot")).toBe(false);
    expect(fits("Python Developer", "Backend Developer", [], "Experience with Python, Docker")).toBe(true);
    expect(fits("Backend Developer", "Middle PHP Developer", ["python"])).toBe(false);
    expect(fits("Backend Developer", "Backend Developer (Python)", ["python"])).toBe(true);
    expect(fits("Software Engineer", "Senior Java Developer", ["python"])).toBe(false);
  });

  it("knows every role it offers", () => {
    for (const r of ROLE_CHOICES.flatMap((c) => c.roles)) expect(roleRead(r), r).toBe("known");
    expect(roleRead("Менеджер")).toBe("wide");
    expect(roleRead("Логіст")).toBe("words");
  });
});

describe("requirements outside development", () => {
  it("reads tools of testers, marketers and recruiters", () => {
    expect(extractSkills("Досвід роботи з Postman, Jira та TestRail, написання тест-кейсів")).toEqual(["jira", "postman", "test_docs", "testrail"]);
    expect(extractSkills("Google Ads, Meta Ads, GA4; холодні дзвінки")).toEqual(["cold_calls", "ga4", "google_ads", "meta_ads"]);
  });
  it("does not take a company's talk about itself for a requirement", () => {
    const text = "Python, Django, PostgreSQL, Jira. We offer: performance review twice a year, friendly recruitment, onboarding.";
    expect(jobAsks(job("Python Developer", text))).toEqual({ required: ["django", "postgres", "python"], nice: ["jira"] });
    // A company that writes its own name does not ask for its product, and a sales job does not ask for security skills.
    expect(jobAsks({ ...job("Account Executive", "GitLab cares about speed, security, and trust. Salesforce, Excel"), company: "GitLab" }).required).toEqual(["excel", "salesforce"]);
    expect(jobAsks(job("HR Manager", "Recruitment, onboarding, Jira")).required).toEqual(["jira", "onboarding", "recruiting"]);
  });
  it("keeps Ukrainian nice-to-haves apart", () => {
    expect(jobAsks(job("QA Engineer", "Потрібно: Postman, SQL.\nБуде плюсом: Selenium"))).toEqual({ required: ["postman", "sql"], nice: ["selenium"] });
  });
  it("lets the right role at the right level fit when no skill was recognised, and says so", () => {
    const p: ProofProfile = { userId: "u", targetRoles: ["Project Manager"], seniority: "mid", yearsExperience: 4, skills: [], facts: [], locations: [], workplaces: ["remote"], workAuthorization: ["UA"] };
    const m = match(p, job("Project Manager", "Лідерство і порядок"));
    expect(m).toMatchObject({ read: false, eligible: true });
    expect(m.score).toBeGreaterThanOrEqual(65);
  });
});

it("does not read a view counter as the year of publication", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  expect(parseDjinniDetail("Published 7 December 1195 views · 40 applications", now).publishedAt).toBe("2026-12-07T00:00:00.000Z");
  expect(parseDjinniDetail("Published 7 December 2025 · All time: 10 views · 1 applications", now).publishedAt).toBe("2025-12-07T00:00:00.000Z");
  expect(parseDjinniDetail("Published 7 December 2055 views · 40 applications", now).publishedAt).toBe("2026-12-07T00:00:00.000Z");
});
