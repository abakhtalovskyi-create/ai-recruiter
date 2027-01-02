import { describe, expect, it } from "vitest";
import { type FeedSource, type Fetch, feedsOn, parseArbeitnow, parseHimalayas, parseJobicy, parseRemoteOk, parseRemotive, readFeed } from "../src/index.js";

// Shaped after each site's published description of its feed.
const himalaya = (o: object = {}) => ({ title: "Senior Backend Engineer", companyName: "Acme", guid: "https://himalayas.app/companies/acme/jobs/senior-backend-engineer", applicationLink: "https://himalayas.app/companies/acme/jobs/senior-backend-engineer",
  description: "<p>Go &amp; PostgreSQL</p>", employmentType: "Full Time", minSalary: 5000, maxSalary: 7000, currency: "EUR", salaryPeriod: "monthly", pubDate: 1798800000, expiryDate: 1801400000, locationRestrictions: [{ alpha2: "UA", name: "Ukraine", slug: "ukraine" }], ...o });

describe("job sites with open feeds", () => {
  it("reads Himalayas: pay by the year, countries, last day", () => {
    const [j] = parseHimalayas({ jobs: [himalaya()] });
    expect(j).toMatchObject({ id: "himalayas:himalayas:companies/acme/jobs/senior-backend-engineer", company: "Acme", workplace: "remote", locations: ["Ukraine"], description: "Go & PostgreSQL", salary: { min: 60000, max: 84000, currency: "EUR" } });
    expect(j!.signals?.expiresAt).toBe(new Date(1801400000_000).toISOString());
    expect(parseHimalayas({ jobs: [himalaya({ locationRestrictions: [], salaryPeriod: "fortnightly", minSalary: 2000, maxSalary: null })] })[0]).toMatchObject({ locations: ["Worldwide"], salary: { min: 52000, max: undefined } });
    expect(parseHimalayas({ jobs: [himalaya({ locationRestrictions: ["Poland"] })] })[0]!.locations).toEqual(["Poland"]);
  });
  it("skips the legal notice of Remote OK and its zero salaries", () => {
    const jobs = parseRemoteOk([{ legal: "API Terms of Service" }, { id: "77", position: "React Developer", company: "\u00c5\u008cURA", url: "https://remoteok.com/remote-jobs/77", date: "2027-01-01T10:00:00+00:00", location: "", salary_min: 0, salary_max: 0, description: "x" }]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ externalId: "77", company: "ŌURA", locations: ["Remote"], salary: undefined, publishedAt: "2027-01-01T10:00:00.000Z" });
  });
  it("reads Jobicy, Remotive and Arbeitnow", () => {
    expect(parseJobicy({ jobs: [{ id: 5, url: "https://jobicy.com/jobs/5-qa", jobTitle: "QA Engineer &amp; Tester", companyName: "C", jobGeo: "Poland,  Ukraine", jobType: ["full-time"], jobDescription: "<p>Cypress</p>", pubDate: "2027-01-01 08:00:00", salaryMin: "40", salaryMax: 60, salaryCurrency: "USD", salaryPeriod: "hourly" }] })[0])
      .toMatchObject({ title: "QA Engineer & Tester", locations: ["Poland", "Ukraine"], employmentType: "full-time", publishedAt: "2027-01-01T08:00:00.000Z", salary: { min: 83200, max: 124800 } });
    expect(parseRemotive({ jobs: [{ id: 1, url: "https://remotive.com/remote-jobs/1", title: "Designer", company_name: "D", candidate_required_location: "Europe, UK", salary: "$50k - $60k", publication_date: "2027-01-01T08:00:00", description: "" }] })[0]).toMatchObject({ locations: ["Europe", "UK"], salary: { min: 50000, max: 60000 } });
    expect(parseArbeitnow({ data: [{ slug: "dev-1", company_name: "E", title: "Java Developer", remote: false, url: "https://www.arbeitnow.com/jobs/dev-1", location: "Berlin", created_at: 1798800000, description: "" }] })[0]).toMatchObject({ id: "arbeitnow:arbeitnow:dev-1", workplace: "unknown", locations: ["Berlin"] });
    expect(parseArbeitnow({ data: ["https://www.arbeitnow.nl/jobs/x", "https://arbeitnow.nl.evil.com/x"].map((url) => ({ slug: "x", company_name: "E", title: "Java Developer", url })) })).toHaveLength(1);
  });
  it("drops broken rows and links that leave the site, and reports a changed feed", () => {
    expect(parseHimalayas({ jobs: [{ title: 1 }, himalaya({ applicationLink: "javascript:alert(1)" }), himalaya({ applicationLink: "https://himalayas.app.evil.com/x" }), himalaya()] })).toHaveLength(1);
    expect(() => parseHimalayas({ error: "moved" })).toThrow("unexpected answer");
  });
  it("asks Remotive and Arbeitnow first", () => {
    expect(feedsOn()).toEqual(["himalayas", "remoteok", "jobicy"]);
    expect(feedsOn(" Remotive ,nonsense")).toEqual(["himalayas", "remoteok", "jobicy", "remotive"]);
  });
  it("asks Himalayas for Ukraine first, sends the key, and stops when the day's limit is over", async () => {
    const calls: [string, unknown][] = [], waits: number[] = [];
    const fetch = (async (url: string, headers?: unknown) => { calls.push([url, headers]); return calls.length < 3 ? { ok: true, status: 200, json: async () => ({ jobs: [himalaya()] }) } : { ok: false, status: 429, headers: { get: () => "20752" } }; }) as unknown as Fetch;
    const got: string[] = [];
    await expect((async () => { for await (const page of readFeed("himalayas", { fetch, sleep: async (ms) => waits.push(ms), delayMs: 1, himalayasKey: "K" })) got.push(...page.map((j) => j.id)); })()).rejects.toThrow("free again in 6 h");
    expect(got).toHaveLength(2);
    expect(waits).toEqual([1, 1]);
    expect(calls[0]).toEqual(["https://himalayas.app/jobs/api/search?q=software%20engineer&country=UA&sort=recent&page=1", { authorization: "Bearer K" }]);
  });
  it("follows the cursor, waits after 429 and keeps digital jobs only", async () => {
    const urls: string[] = [], waits: number[] = [], row = (id: number, jobTitle: string) => ({ id, url: `https://jobicy.com/jobs/${id}`, jobTitle, companyName: "C" });
    const answers = [{ status: 429 }, { jobs: [row(1, "Frontend Developer"), row(2, "Truck Driver")], nextCursor: "a b" }, { jobs: [row(3, "Data Analyst")], nextCursor: null }];
    const fetch = (async (url: string) => { urls.push(url); const a = answers.shift()!; return "status" in a ? { ok: false, status: 429 } : { ok: true, status: 200, json: async () => a }; }) as unknown as Fetch;
    const got: string[] = [];
    for await (const page of readFeed("jobicy" as FeedSource, { fetch, sleep: async (ms) => waits.push(ms), delayMs: 1, pauseMs: 50 })) got.push(...page.map((j) => j.externalId));
    expect(got).toEqual(["1", "3"]);
    expect(waits).toEqual([50, 1, 1]);
    expect(urls.at(-1)).toBe("https://jobicy.com/api/jobs?count=100&cursor=a%20b");
  });
});
