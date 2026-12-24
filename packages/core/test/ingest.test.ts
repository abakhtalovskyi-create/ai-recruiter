import { describe, expect, it } from "vitest";
import { ashby, crawl, greenhouse, htmlToText, lever, salaryFromText, yearly } from "../src/index.js";
import { fakeFetch, fixture } from "./helpers.js";

describe("greenhouse", () => {
  it("normalises jobs and decodes escaped HTML", async () => {
    const f = fakeFetch({ "boards-api.greenhouse.io/v1/boards/acme/jobs": fixture("greenhouse.json") });
    const jobs = await greenhouse({ board: "acme", company: "Acme" }, f);
    expect(f.calls[0]).toBe("https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true");
    expect(jobs).toHaveLength(2);
    const j = jobs[0]!;
    expect(j.id).toBe("greenhouse:acme:4011");
    expect(j.workplace).toBe("remote");
    expect(j.locations).toEqual(["Remote - US"]);
    expect(j.description).toContain("• Strong TypeScript and Node.js");
    expect(j.description).not.toMatch(/<|&lt;/);
    expect(j.salary).toEqual({ min: 160000, max: 200000, currency: "USD", period: "year" });
    expect(j.publishedAt).toBe("2026-12-10T10:00:00-05:00");
  });

  it("throws a SourceError on HTTP failure", async () => {
    await expect(greenhouse({ board: "nope" }, fakeFetch({ greenhouse: 404 }))).rejects.toThrow("greenhouse:nope 404");
  });
});

describe("lever", () => {
  it("joins lists into the description and converts monthly pay to yearly", async () => {
    const jobs = await lever({ board: "globex" }, fakeFetch({ "api.lever.co/v0/postings/globex": fixture("lever.json") }));
    const j = jobs[0]!;
    expect(j.workplace).toBe("remote");
    expect(j.department).toBe("Platform");
    expect(j.description).toContain("Requirements\n• 4+ years of backend experience");
    expect(j.salary).toEqual({ min: 72000, max: 96000, currency: "EUR", period: "year" });
    expect(j.publishedAt).toMatch(/^2026-12-/);
  });
});

describe("ashby", () => {
  it("skips unlisted jobs and reads compensation summary", async () => {
    const jobs = await ashby({ board: "initech" }, fakeFetch({ "api.ashbyhq.com/posting-api/job-board/initech": fixture("ashby.json") }));
    expect(jobs.map((j) => j.externalId)).toEqual(["9f-1"]);
    expect(jobs[0]!.workplace).toBe("hybrid");
    expect(jobs[0]!.salary).toEqual({ min: 210000, max: 260000, currency: "USD", period: "year" });
  });
});

describe("crawl", () => {
  it("keeps going when one board fails", async () => {
    const f = fakeFetch({
      "boards/acme": fixture("greenhouse.json"),
      "postings/globex": fixture("lever.json"),
      "boards/broken": 500,
    });
    const r = await crawl(
      [
        { source: "greenhouse", board: "acme" },
        { source: "greenhouse", board: "broken" },
        { source: "lever", board: "globex" },
      ],
      f,
      2,
    );
    expect(r.jobs).toHaveLength(3);
    expect(r.errors).toEqual([{ source: "greenhouse", board: "broken", message: "greenhouse:broken 500 board fetch failed" }]);
  });
});

describe("text helpers", () => {
  it("parses salary ranges in common spellings", () => {
    expect(salaryFromText("Pay: €60k–80k")).toEqual({ min: 60000, max: 80000, currency: "EUR", period: "year" });
    expect(salaryFromText("$95 - $120 per hour")).toBeUndefined();
    expect(salaryFromText("no numbers")).toBeUndefined();
  });
  it("annualises", () => {
    expect(yearly(50, "hourly")).toBe(104000);
    expect(yearly(100000, undefined)).toBe(100000);
  });
  it("strips tags", () => {
    expect(htmlToText("<p>a&amp;b</p><ul><li>x</li></ul>")).toBe("a&b\n• x");
  });
});
