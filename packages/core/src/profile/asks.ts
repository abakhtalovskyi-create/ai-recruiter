import type { Job } from "../types.js";
import { readTitle } from "./roles.js";
import { requiredAndNice } from "./skills.js";

export interface Asks { required: string[]; nice: string[] }

/** Words every company writes about itself ("performance review twice a year"): a requirement only in these jobs. */
const ONLY_FOR: Record<string, string[]> = {
  recruiting: ["hr"], sourcing: ["hr"], onboarding: ["hr"], performance_review: ["hr"], hr_admin: ["hr"], comp_ben: ["hr"], employer_brand: ["hr"], ats: ["hr"],
  linkedin: ["hr", "sales", "marketing"], negotiation: ["sales", "hr", "project", "product"], presentations: ["sales"], cold_email: ["sales", "marketing"], lead_generation: ["sales", "marketing"],
  smm: ["marketing"], influencers: ["marketing"], affiliate: ["marketing", "sales"], content: ["marketing"], landing_pages: ["marketing", "design"], crm_marketing: ["marketing", "product"], copywriting: ["marketing"],
  regression: ["qa"], test_docs: ["qa"], bug_reports: ["qa"], devtools: ["qa"], b2b: ["sales", "marketing"], upwork: ["sales"], seo: ["marketing"], email_marketing: ["marketing"],
  user_stories: ["ba", "product", "project"], roadmap: ["product", "project"], backlog: ["product", "project", "ba"], custdev: ["product", "design", "ba"], cjm: ["product", "design", "marketing", "ba"], risk_management: ["project"],
  /* "dev" is any developer */ security: ["dev", "devops", "security", "architect", "qa"],
  prototyping: ["design", "ba", "product"], ux_research: ["design", "product"],
};
/** Everyday tools. With real skills in the description they are a detail, not a reason to say "you lack Jira". */
const SIDE = new Set(["jira", "confluence", "notion", "trello", "asana", "clickup", "git", "agile", "scrum", "kanban", "linkedin", "crm", "b2b"]);

/** GitLab writes "GitLab" in every line, and that is not a request to know Git. */
const withoutName = (job: Job) => (job.company.length < 3 ? job.description : job.description.replace(new RegExp(`(?<![\\p{L}\\d])${job.company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "giu"), " "));

const BY_JOB = new WeakMap<Job, Asks>();
const BY_TEXT = new Map<string, Asks>();

/** The store has already read it when the job was saved: no need to do it again for thousands of them. */
export function keepAsks(job: Job, a: Asks): Job { BY_JOB.set(job, a); return job; }

/** What a vacancy asks for. Reading it is the slow part and does not depend on the person, so it is kept. */
export function jobAsks(job: Job): Asks {
  let a = BY_JOB.get(job);
  if (a) return a;
  const key = `${job.id}|${job.title}|${job.description.length}`;
  a = BY_TEXT.get(key);
  if (!a) {
    const title = readTitle(job.title), all = requiredAndNice(withoutName(job));
    const here = (k: string) => !ONLY_FOR[k] || ONLY_FOR[k].some((r) => (r === "dev" ? title.dev : title.roles.has(r)));
    const required = all.required.filter(here), main = required.filter((k) => !SIDE.has(k)), side = main.length >= 3;
    a = { required: side ? main : required, nice: [...all.nice.filter(here), ...(side ? required.filter((k) => SIDE.has(k)) : [])] };
    if (BY_TEXT.size > 20_000) BY_TEXT.clear();
    BY_TEXT.set(key, a);
  }
  BY_JOB.set(job, a);
  return a;
}
