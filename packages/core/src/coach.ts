import type { T } from "./i18n/t.js";

/**
 * Weekly coach (M7): where the funnel leaks and three experiments for next week.
 * Rules, not a model: every suggestion follows from a number the person can see.
 */
export interface WeekNumbers {
  applied: number; answered: number; interviews: number; offers: number; rejected: number; ghosted: number;
  /** Jobs we showed this week and how many the person said "apply" to. */
  shown: number; picked: number;
  /** Eligible jobs on the market for them in the last 7 days. */
  eligibleWeek: number;
}

export interface CoachWeek {
  bottleneck: "few_applications" | "no_answers" | "no_interviews" | "no_offers" | "on_track" | "no_market";
  summary: string;
  experiments: string[];
}

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

const sent = (t: T, n: number) => t("{n, plural, one{# application} other{# applications}}", { n });
const back = (t: T, n: number) => t("{n, plural, one{# reply} other{# replies}}", { n });

export function coachWeek(t: T, w: WeekNumbers, last?: WeekNumbers): CoachWeek {
  const lines = [t("This week: {applied}, {answered}, {interviews, plural, one{# interview} other{# interviews}}{offers}.", { applied: sent(t, w.applied), answered: back(t, w.answered), interviews: w.interviews, offers: w.offers ? t(", {offers, plural, one{# offer} other{# offers}}", { offers: w.offers }) : "" })];
  if (last && last.applied) lines.push(t("The week before: {applied}, {answered}.", { applied: sent(t, last.applied), answered: back(t, last.answered) }));

  if (w.eligibleWeek < 5) return {
    bottleneck: "no_market", summary: [...lines, t("Few jobs came out for your profile this week.")].join(" "),
    experiments: [
      t("Add one more neighbouring role to your profile (for example, Backend next to Python Developer)."),
      t("Think whether hybrid or office would suit you: the report shows how many jobs that adds."),
      t("Check your minimum salary: if it is above the market, it cuts some jobs off."),
    ],
  };
  if (w.applied < 5) return {
    bottleneck: "few_applications", summary: [...lines, t("We lose the most on the number of applications: {shown} shown, {picked} picked.", { shown: w.shown, picked: w.picked })].join(" "),
    experiments: [
      t("Apply to 5 jobs from the list this week, one a day."),
      t("If the list is off, press “Not for me” and say why: the next one will be closer."),
      t("Start with the ones where the light is on: a reply is more likely there."),
    ],
  };
  if (pct(w.answered, w.applied) < 15) return {
    bottleneck: "no_answers", summary: [...lines, t("{applied}% of applications get a reply, which is low: the CV or the letter doesn’t catch.", { applied: pct(w.answered, w.applied) })].join(" "),
    experiments: [
      t("Rewrite the headline of your CV for the one role you want, without listing everything."),
      t("Put a number into at least two achievements: speed, money, users, time."),
      t("Open the letter with your strongest fact for this job, not with “I want to join your team”."),
    ],
  };
  if (w.interviews === 0) return {
    bottleneck: "no_interviews", summary: [...lines, t("There are replies, but no interviews: we lose at the screening.")].join(" "),
    experiments: [
      t("Prepare a 60-second story about yourself for this role and say it out loud."),
      t("Have your salary expectation ready, as a range from the market in your report."),
      t("After the screening, send the recruiter a short thank-you with one fact about a result."),
    ],
  };
  if (w.offers === 0) return {
    bottleneck: "no_offers", summary: [...lines, t("There are interviews. Now the thing is to get to an offer.")].join(" "),
    experiments: [
      t("For each interview prepare 3 stories: situation, action, result."),
      t("After each interview write down the questions that were hard, and work on them."),
      t("Ask for feedback after a rejection: one answer gives more than ten new applications."),
    ],
  };
  return { bottleneck: "on_track", summary: [...lines, t("All is going well.")].join(" "), experiments: [t("Compare offers by full value, not only by the rate."), t("Don’t stop looking until the offer is signed."), t("Update the statuses in the tracker so the picture is complete.")] };
}

export function coachMessage(t: T, c: CoachWeek): string {
  return [t("Your week in short"), "", c.summary, "", t("Try this week:"), ...c.experiments.map((e, i) => `${i + 1}. ${e}`)].join("\n");
}
