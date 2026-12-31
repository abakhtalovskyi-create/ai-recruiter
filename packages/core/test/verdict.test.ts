import { expect, it } from "vitest";
import { advice, fitLine, followUp, replyLevel, replyLine, tier } from "../src/index.js";

const job = (responseActivity?: string, applications30d?: number) => ({ signals: { responseActivity, applications30d } });

it("reads the reply level and never guesses when the source says nothing", () => {
  expect(["Very high", "High", "Medium", "Low", "Very low", undefined, "Whatever"].map((a) => replyLevel(job(a)))).toEqual([3, 3, 2, 1, 1, 0, 0]);
  expect(replyLine(job("High", 7))).toBe("Відповідають активно, лише 7 відгуків за 30 днів");
  expect(replyLine(job("Very high", 0))).toBe("Відповідають активно, ще жодного відгуку");
  expect(replyLine(job("High", 231))).toBe("Відповідають активно, але конкуренція велика: 231 відгук за 30 днів");
  expect(replyLine(job(undefined))).toBe("Про відповіді ще немає даних");
});

it("does not write off a recruiter who answered somebody this week", () => {
  const now = Date.parse("2026-12-31T12:00:00Z"), at = (responseActivity: string | undefined, lastRespondedAt: string) => ({ signals: { responseActivity, lastRespondedAt, applications30d: 81 } });
  expect(replyLine(at("Low", "2026-12-28T12:00:00Z"), now)).toBe("Відповідають рідко, але цього тижня комусь відповіли, 81 відгук за 30 днів");
  expect(replyLine(at("Low", "2026-12-01T12:00:00Z"), now)).toBe("Відповідають рідко, 81 відгук за 30 днів");
  expect(replyLine(at(undefined, "2026-12-30T11:00:00Z"), now)).toBe("Оцінки ще немає, востаннє відповідали 1 день тому, 81 відгук за 30 днів");
});

it("says only what we could read", () => {
  expect(fitLine({ matched: [], missing: [], read: false }, String)).toBe("Вимоги прочитай в описі, ми не змогли їх виписати");
  expect(fitLine({ matched: ["a", "b"], missing: [], read: true }, String)).toBe("Є всі 2 навички, які ми знайшли в описі");
  expect(fitLine({ matched: ["a"], missing: ["b", "c"], read: true }, String)).toBe("Бракує: b, c");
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
