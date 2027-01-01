import { expect, it } from "vitest";
import { coachMessage, coachWeek, translator } from "../src/index.js";

const t = translator("uk");
const base = { applied: 0, answered: 0, interviews: 0, offers: 0, rejected: 0, ghosted: 0, shown: 20, picked: 2, eligibleWeek: 30 };

it("names the leak in the funnel", () => {
  expect(coachWeek(t, { ...base, eligibleWeek: 2 }).bottleneck).toBe("no_market");
  expect(coachWeek(t, { ...base, applied: 2 }).bottleneck).toBe("few_applications");
  expect(coachWeek(t, { ...base, applied: 10, answered: 1 }).bottleneck).toBe("no_answers");
  expect(coachWeek(t, { ...base, applied: 10, answered: 3 }).bottleneck).toBe("no_interviews");
  expect(coachWeek(t, { ...base, applied: 10, answered: 3, interviews: 1 }).bottleneck).toBe("no_offers");
  const m = coachMessage(t, coachWeek(t, { ...base, applied: 10, answered: 1 }));
  expect(m).toMatch(/10%/);
  expect(m.split("\n").filter((l) => /^\d\./.test(l))).toHaveLength(3);
});
