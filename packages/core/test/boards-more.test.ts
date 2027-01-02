import { expect, it } from "vitest";
import { isPool, recruitee, teamtailor, workable } from "../src/index.js";

const answer = (body: unknown, calls: string[] = []) => async (url: string) => (calls.push(url), {
  ok: true, status: 200, json: async () => body, text: async () => String(body),
});

it("recruitee: place from locations, freest way of working, yearly pay, no drafts or talent pools", async () => {
  const offer = { id: 1, title: "Full Stack Developer", careers_url: "https://acme.recruitee.com/o/fsd", company_name: "Acme", status: "published", published_at: "2026-12-21 13:35:52 UTC",
    location: "Remote job", locations: [{ city: "Kyiv", country: "Ukraine" }], remote: true, hybrid: true, on_site: true, description: "<p>Build</p>", requirements: "<p>React</p>",
    salary: { min: "60", max: 80, period: "hour", currency: "PLN" } };
  const jobs = await recruitee({ board: "acme" }, answer({ offers: [offer, { ...offer, id: 2, status: "draft" }, { ...offer, id: 3, title: "Designer (Talent Pool)" }, { ...offer, id: 4, locations: [], salary: { min: null, max: null, period: null, currency: null }, remote: false }] }));
  expect(jobs.map((j) => j.externalId)).toEqual(["1", "4"]);
  expect(jobs[0]).toMatchObject({ id: "recruitee:acme:1", company: "Acme", locations: ["Kyiv, Ukraine"], workplace: "remote", description: "Build\n\nReact", publishedAt: "2026-12-21T13:35:52.000Z", salary: { min: 124800, max: 166400, currency: "PLN" } });
  expect(jobs[1]).toMatchObject({ locations: [], workplace: "hybrid", salary: undefined });
});

it("workable: one job with many cities is one job", async () => {
  const row = { title: "Data Engineer", shortcode: "AB", url: "https://apply.workable.com/j/AB", telecommuting: true, published_on: "2026-11-13", country: "Poland", city: "", description: "<p>SQL</p>" };
  const jobs = await workable({ board: "acme" }, answer({ name: "Acme", jobs: [row, { ...row, country: "Ukraine", city: "Lviv" }, { ...row }, { ...row, shortcode: "CD", title: "Writer (Future Openings 2026, global)" }] }));
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({ id: "workable:acme:AB", company: "Acme", locations: ["Poland", "Lviv, Ukraine"], workplace: "remote", description: "SQL" });
});

it("teamtailor: reads the feed page by page, and a web page is not a feed", async () => {
  const item = (n: number) => `<item><title>QA &amp; Support ${n}</title><description>&lt;p&gt;C&amp;amp;C &lt;b&gt;tests&lt;/b&gt;&lt;/p&gt;</description><pubDate>Wed, 30 Dec 2026 14:15:18 +0200</pubDate><link>https://acme.teamtailor.com/jobs/${n}</link><remoteStatus>hybrid</remoteStatus><guid>g${n}</guid><tt:locations><tt:location><tt:name>Office</tt:name><tt:city>Lviv</tt:city><tt:country>Ukraine</tt:country></tt:location></tt:locations><tt:department>QA</tt:department><tt:role/></item>`;
  const feed = (n: number, from = 0) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Acme</title>${Array.from({ length: n }, (_, i) => item(from + i)).join("")}</channel></rss>`;
  const calls: string[] = [];
  const jobs = await teamtailor({ board: "acme" }, async (url) => { calls.push(url); const second = url.includes("offset=100"); return { ok: true, status: 200, json: async () => ({}), text: async () => (second ? feed(2, 100) : feed(100)) }; });
  expect(calls).toHaveLength(2);
  expect(jobs).toHaveLength(102);
  expect(jobs[0]).toMatchObject({ id: "teamtailor:acme:g0", company: "Acme", title: "QA & Support 0", description: "C&C tests", locations: ["Lviv, Ukraine"], workplace: "hybrid", department: "QA", publishedAt: "2026-12-30T12:15:18.000Z" });
  await expect(teamtailor({ board: "acme" }, answer("<html></html>"))).rejects.toThrow("not a feed");
});

it("tells a talent pool from a job", () => {
  expect(["Lecturers Talent Pool | Laba", "Spontaneous application", "Business Analyst Career Opportunities at Dev.Pro - 01"].every(isPool)).toBe(true);
  expect(["Talent Acquisition Specialist", "Application Security Engineer", "Community Manager"].some(isPool)).toBe(false);
});
