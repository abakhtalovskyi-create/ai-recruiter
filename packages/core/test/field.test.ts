import { describe, expect, it } from "vitest";
import { fieldOf } from "../src/index.js";

describe("the house of a job", () => {
  it.each([
    ["Embedded Linux Engineer", "Robotics", 0], ["Software Engineer", "Talent Acquisition", 0], ["Engineering Manager, Billing", "Engineering & Design", 0],
    ["Team Lead of Affiliates", "Design", 5], ["Senior Manager, Technical Recruiting (Product & Design)", "People", 7], ["Product Designer", "Product", 2],
    ["Data Analyst", "Production, Operations & Quality", 3], ["QA Engineer", "Engineering", 1], ["Product Manager", "R&D", 4], ["Solutions Engineer", "Sales", 6],
    ["Customer Success Manager", "Customer Success", 8], ["Middle", "QA", 1], ["Growth Operations", "Marketing", 5], ["Barista", undefined, 8], ["Head of Operations", "G&A", 4], ["CEO", undefined, 4],
  ] as const)("%s in %s", (title, department, house) => { expect(fieldOf({ title, department })).toBe(house); });
});
