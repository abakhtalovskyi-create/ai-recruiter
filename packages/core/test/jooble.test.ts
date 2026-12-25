import { expect, it } from "vitest";
import { joobleSalary, jooble, parseJooble } from "../src/index.js";
import { fixture } from "./helpers.js";

it("parses Jooble UA results, skips broken items", () => {
  const jobs = parseJooble(fixture("jooble-ua.json"));
  expect(jobs).toHaveLength(2);
  const [a, b] = jobs;
  expect(a!.title).toBe("Python розробник (Middle)");
  expect(a!.salary).toEqual({ min: 720000, max: 1080000, currency: "UAH", period: "year" });
  expect(a!.publishedAt?.slice(0, 10)).toBe("2026-12-23");
  expect(b!.workplace).toBe("remote");
  expect(b!.signals?.agency).toBe(true);
  expect(b!.salary).toEqual({ min: 18000, max: undefined, currency: "USD", period: "year" });
});

it("salary text forms", () => {
  expect(joobleSalary("до 50 000 грн")).toEqual({ min: undefined, max: 600000, currency: "UAH", period: "year" });
  expect(joobleSalary("за домовленістю")).toBeUndefined();
});

it("pages until empty and posts the key in the URL", async () => {
  const calls: string[] = [];
  const post = async (url: string, body: unknown) => {
    calls.push(`${url} ${JSON.stringify(body)}`);
    return { ok: true, status: 200, json: async () => ((body as { page: string }).page === "1" ? fixture("jooble-ua.json") : { jobs: [] }) };
  };
  const jobs = await jooble({ keywords: "python", key: "KEY", pages: 5 }, post);
  expect(jobs).toHaveLength(2);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toContain("https://ua.jooble.org/api/KEY");
});
