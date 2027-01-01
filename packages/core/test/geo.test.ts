import { describe, expect, it } from "vitest";
import { blockText, countryName, match, placeFits, readPlaces, translator, type Job, type ProofProfile } from "../src/index.js";

const c = (...l: string[]) => readPlaces(l).countries.sort().join(" ");

describe("places", () => {
  it("reads countries, cities and states the way boards write them", () => {
    expect(c("London, UK")).toBe("GB");
    expect(c("San Francisco, CA; New York, NY")).toBe("US");
    expect(c("Remote - US")).toBe("US");
    expect(c("Remote, Canada")).toBe("CA");
    expect(c("Bengaluru, India", "Singapore")).toBe("IN SG");
    expect(c("Kyiv, Ukraine")).toBe("UA");
    expect(c("Варшава")).toBe("PL");
    expect(c("UA")).toBe("UA");
    expect(c("IRL")).toBe("IE");
    expect(c("Atlanta, Georgia")).toBe("US");
    expect(c("São Paulo, Brazil")).toBe("BR");
    expect(c("Mexico City")).toBe("MX");
    expect(c("Dublin, Ireland")).toBe("IE");
    expect(c("Headquarters")).toBe("");
  });
  it("knows who a region lets in", () => {
    const fits = (where: string, ...mine: string[]) => placeFits(readPlaces([where]), mine);
    expect(fits("Remote - EMEA", "UA")).toBe(true);
    expect(fits("Remote - EMEA", "US")).toBe(false);
    expect(fits("LATAM", "BR")).toBe(true);
    expect(fits("Remote (European Union)", "PL")).toBe(true);
    expect(fits("Remote (European Union)", "UA")).toBe(false);
    expect(fits("Berlin", "EU")).toBe(true);
    expect(fits("Berlin", "PL")).toBe(false);
    expect(fits("Anywhere in the world", "KE")).toBe(true);
    expect(fits("Head office", "KE")).toBe(true);
  });
  it("names the place in the reader's language", () => {
    expect(countryName("DE", "uk-UA")).toBe("Німеччина");
    expect(blockText(translator("en"), { kind: "country", places: ["Europe", "US"] })).toBe("You need the right to work in: Europe, United States");
  });
});

it("compares pay in different currencies only roughly", () => {
  const p: ProofProfile = { userId: "u", targetRoles: ["Backend Engineer"], skills: [], facts: [], locations: [], workplaces: [], workAuthorization: ["GB"], salaryFloor: { amount: 60_000, currency: "EUR" } };
  const job = (max: number): Job => ({ id: "x", source: "lever", board: "a", externalId: "1", company: "A", title: "Backend Engineer", url: "u", locations: ["London"], workplace: "remote", description: "", salary: { max, currency: "GBP", period: "year" } });
  expect(match(p, job(48_000)).eligible).toBe(true);
  expect(match(p, job(30_000)).blockers).toEqual([{ kind: "salary", asks: "£30,000" }]);
});
