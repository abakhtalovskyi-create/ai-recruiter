import { describe, expect, it } from "vitest";
import { askText, companyKey, translator } from "../src/index.js";

describe("people the person knows", () => {
  it("sees one company behind different spellings", () => {
    for (const s of ["Grammarly", "grammarly, Inc.", "GRAMMARLY LLC", "ТОВ Grammarly"]) expect(companyKey(s)).toBe("grammarly");
    expect(companyKey("ТОВ «Нова Пошта»")).toBe(companyKey("Нова Пошта"));
    expect(companyKey("Booking.com")).not.toBe(companyKey("Booking Holdings"));
    expect(companyKey("Inc.")).toBe("inc");
    expect(companyKey(" , ")).toBe("");
  });
  it("asks about the job when there is one, and who to talk to when there isn’t", () => {
    const t = translator("en"), job = askText(t, { name: "Ira", from: "worked", company: "Acme", job: { title: "QA", url: "https://x.test/1" } });
    expect(job).toContain("Hi, Ira!"); expect(job).toContain("https://x.test/1"); expect(job).toContain("If it’s awkward");
    expect(askText(t, { name: "Ira", from: "met", company: "Acme" })).toMatch(/^Hello, Ira! We’ve met before/);
  });
});
