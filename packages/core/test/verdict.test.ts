import { expect, it } from "vitest";
import { advice, followUp, replyLevel, replyLine, tier } from "../src/index.js";

const job = (responseActivity?: string, applications30d?: number) => ({ signals: { responseActivity, applications30d } });

it("reads the reply level and never guesses when the source says nothing", () => {
  expect(["Very high", "High", "Medium", "Low", "Very low", undefined, "Whatever"].map((a) => replyLevel(job(a)))).toEqual([3, 3, 2, 1, 1, 0, 0]);
  expect(replyLine(job("High", 7))).toBe("Відповідають активно, лише 7 відгуків за 30 днів");
  expect(replyLine(job("Very high", 0))).toBe("Відповідають активно, ще жодного відгуку");
  expect(replyLine(job("High", 231))).toBe("Відповідають активно, але конкуренція велика: 231 відгук за 30 днів");
  expect(replyLine(job(undefined))).toBe("Про відповіді ще немає даних");
});

it("puts a vacancy first only when it fits and they answer", () => {
  expect(tier(job("High", 40), { score: 70 })).toBe("start");
  expect(tier(job("High", 400), { score: 90 })).toBe("good");
  expect(tier(job("Low", 4), { score: 90 })).toBe("good");
  expect(tier(job("High", 4), { score: 50 })).toBe("maybe");
  expect(advice(job("High", 4), { score: 90, eligible: false })).toBe("Не проходить твої умови");
  expect(advice(job("Low"), { score: 90, eligible: true })).toBe("Підходиш, але тут рідко відповідають");
});

it("writes a follow-up", () => {
  expect(followUp({ title: "QA Engineer", days: 8 })).toContain("він у вас уже тиждень.");
  expect(followUp({ title: "QA Engineer", days: 15 })).toContain("2 тижні");
});
