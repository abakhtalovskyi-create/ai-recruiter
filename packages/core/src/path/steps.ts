import { msg } from "../i18n/t.js";
import type { CoachWeek } from "../coach.js";

/** One thing a week besides applications. The link opens the place where it is done. */
export interface Step { title: string; why: string; how: string; href?: string; /** What to write down when it is done. */ ask: string }
export const STEPS = {
  people: { title: msg("Write to five people you have worked with"), why: msg("They know your work, so you don’t start in the common queue."), how: msg("One message each: what you’re looking for, and whether their company or friends need it. Don’t ask “do you have a job for me”, ask who to talk to."), href: "/app/people", ask: msg("Who did you write to, and did anyone answer?") },
  headline: { title: msg("Rewrite the headline of your CV for one role"), why: msg("It’s the first line a recruiter reads, and a list of everything reads as nothing."), how: msg("The role, years, the two strongest skills and what you worked on. Take the job title from the jobs you apply to."), href: "/app/profile", ask: msg("Paste the new headline") },
  numbers: { title: msg("Put a number into two results"), why: msg("“Sped up the report from 40 minutes to 3” is remembered, “worked on reports” isn’t."), how: msg("Take time, money, people or errors. If you don’t remember exactly, write “about”, but don’t invent."), href: "/app/profile#facts", ask: msg("Which results, and with which numbers?") },
  projects: { title: msg("Finish one thing you can show"), why: msg("Without paid work in this direction, a finished piece is the proof."), how: msg("Small and complete is better than big and abandoned. Take a task from a job you like and solve it."), href: "/app/profile#facts", ask: msg("What did you make, and where can it be seen?") },
  skill: { title: msg("Close one gap the jobs ask for"), why: msg("Your report shows which skill is missing most often in the jobs that fit you."), how: msg("One skill, one small task with it, and a fact in your profile about what you made."), href: "/app/report", ask: msg("Which skill, and what did you do with it?") },
  story: { title: msg("Tell about yourself in 60 seconds, out loud"), why: msg("Every first call begins with it, and the first time shouldn’t be on the call."), how: msg("Who you are, one strong result, why this kind of job. Record it on your phone and listen once."), ask: msg("What result do you tell about?") },
  stories: { title: msg("Prepare three stories for the interview"), why: msg("Most interview questions are answered with the same few stories."), how: msg("A hard task, a mistake, an argument. In each: what was happening, what you did, how it ended."), ask: msg("Three stories, a line about each") },
  pay: { title: msg("Decide on your salary range"), why: msg("The question comes in the first call, and a guess costs money."), how: msg("Take the range from your report. The lower figure is the one you would really accept."), href: "/app/report", ask: msg("What range did you choose?") },
  follow: { title: msg("Write again where there’s no answer"), why: msg("An application gets lost more often than refused."), how: msg("Short, a week after applying: one fact that fits the job and one question. The text is ready in “Applications”."), href: "/app/applications", ask: msg("Who did you write to?") },
  lessons: { title: msg("Go over the refusals and hard questions"), why: msg("Three refusals at the same stage aren’t chance."), how: msg("Mark the stage of each one. Where do most end: at the CV, at the call, at the test task?"), href: "/app/applications", ask: msg("At which stage do you lose most, and what will you change?") },
  wider: { title: msg("Open the search wider by one condition"), why: msg("There are fewer jobs than you can apply to."), how: msg("A neighbouring job title, hybrid next to remote, or one more country. The report shows what adds most."), href: "/app/profile", ask: msg("What did you add?") },
} satisfies Record<string, Step>;
export type StepKey = keyof typeof STEPS;
export const isStep = (s: unknown): s is StepKey => typeof s === "string" && Object.hasOwn(STEPS, s);

/** What helps most where the search is stuck. */
const CURE: Record<CoachWeek["bottleneck"], StepKey[]> = {
  no_market: ["wider", "people"], few_applications: [], no_answers: ["headline", "numbers", "follow"], no_interviews: ["story", "pay"], no_offers: ["stories", "lessons"], on_track: [],
};
const ORDER: StepKey[] = ["headline", "numbers", "people", "story", "follow", "skill", "stories", "pay", "lessons"];
/** Worth doing again once everything has been done. */
const AGAIN: StepKey[] = ["people", "follow", "skill", "lessons"];

/** The step of a new week: first what the numbers ask for, then the usual order. done: steps of the past weeks, oldest first. */
export function nextStep(done: StepKey[], o: { bottleneck?: CoachWeek["bottleneck"]; newcomer?: boolean; urgent?: boolean; /** The order advised to this very person. */ lead?: StepKey[] } = {}): StepKey {
  const had = new Set(done), want = [...(o.bottleneck ? CURE[o.bottleneck] : []), ...(o.lead ?? []), ...(o.urgent ? (["people"] as const) : []), ...(o.newcomer ? (["projects"] as const) : []), ...ORDER];
  const fresh = want.find((k) => !had.has(k));
  if (fresh) return fresh;
  // Everything has been done once: the one left alone for the longest time.
  return [...AGAIN].sort((a, b) => done.lastIndexOf(a) - done.lastIndexOf(b))[0]!;
}

/** The whole way, as the person sees it. */
export const STAGES = ["need", "direction", "cv", "search", "talks", "offer", "start"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_NAMES: Record<Stage, string> = { need: msg("What you need"), direction: msg("Direction"), cv: msg("CV##stage"), search: msg("Applications"), talks: msg("Talks"), offer: msg("Offer##stage"), start: msg("First day at work") };
export function stageOf(x: { need: boolean; started: boolean; cv: boolean; sent: number; talks: number; offers: number; found: boolean }): Stage {
  return x.found ? "start" : x.offers ? "offer" : x.talks ? "talks" : !x.need ? "need" : !x.started ? "direction" : !x.cv ? "cv" : "search";
}
