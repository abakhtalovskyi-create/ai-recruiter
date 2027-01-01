import { type T, msg } from "../i18n/t.js";
import { levelSection, levelView } from "./level.js";
import { diagnose, type Diagnostic } from "../score/diagnostic.js";
import { replyLine } from "../verdict.js";
import { match } from "../score/match.js";
import type { Job, ProofProfile, Workplace } from "../types.js";

const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"];

export interface WhatIf {
  label: string;
  extraJobs: number;
  /** Which vacancies open up, for the picture in the report. */
  jobs: string[];
}

/** How many more jobs open up if one thing changes. Only levers the person controls. */
export function whatIfs(t: T, p: ProofProfile, jobs: Job[], now: Date, windowDays = 30): WhatIf[] {
  const since = now.getTime() - windowDays * 86_400_000;
  const recent = jobs.filter((j) => !j.publishedAt || Date.parse(j.publishedAt) >= since);
  const closed = recent.filter((j) => !match(p, j, { quick: true }).eligible);
  const opens = (label: string, q: ProofProfile): WhatIf => {
    const ids = closed.filter((j) => match(q, j, { quick: true }).eligible).map((j) => j.id);
    return { label, extraJobs: ids.length, jobs: ids };
  };
  const out: WhatIf[] = [];
  const en = CEFR.indexOf(p.englishLevel ?? "");
  if (en >= 0 && en < CEFR.length - 1) {
    out.push(opens(t("English {en} instead of {en2}", { en: CEFR.at(en + 1)!, en2: CEFR.at(en)! }), { ...p, englishLevel: CEFR.at(en + 1) }));
  }
  for (const w of ["hybrid", "onsite"] as Workplace[]) {
    if (p.workplaces.length && !p.workplaces.includes(w)) {
      out.push(opens(w === "hybrid" ? t("Ready for hybrid") : t("Ready to work in an office"), { ...p, workplaces: [...p.workplaces, w] }));
    }
  }
  if (p.locations.length) out.push(opens(t("Ready to move to another city"), { ...p, locations: [] }));
  return out.filter((x) => x.extraJobs > 0).sort((a, b) => b.extraJobs - a.extraJobs);
}

const SKILL_NAMES: Record<string, string> = {
  cicd: "CI/CD", sql: "SQL", aws: "AWS", gcp: "GCP", llm: "LLM", ab_testing: msg("A/B testing"), rest: "REST API",
  node: "Node.js", nextjs: "Next.js", postgres: "PostgreSQL", reactnative: "React Native", ml: "Machine learning",
  distributed: "Distributed systems", testing: msg("Test automation"), fastapi: "FastAPI", typescript: "TypeScript", javascript: "JavaScript",
  mysql: "MySQL", bigquery: "BigQuery", graphql: "GraphQL", mongodb: "MongoDB", kubernetes: "Kubernetes", csharp: "C#", cpp: "C++", ios: "iOS", php: "PHP", dbt: "dbt", grpc: "gRPC", powerbi: "Power BI", pytorch: "PyTorch", tensorflow: "TensorFlow",
  testrail: "TestRail", jmeter: "JMeter", devtools: "DevTools", charles: msg("Charles or Fiddler"), test_docs: msg("Test cases and checklists"), bug_reports: msg("Bug reports"), regression: msg("Regression testing"),
  api_testing: msg("API testing"), mobile_testing: msg("Mobile testing"), clickup: "ClickUp", ms_project: "MS Project", bpmn: "BPMN", uml: "UML", user_stories: "User stories", cjm: "CJM", custdev: msg("Customer research"),
  unit_economics: msg("Unit economics"), risk_management: msg("Risk management"), ga4: "Google Analytics", gtm: "Google Tag Manager", google_ads: "Google Ads", meta_ads: "Meta Ads", tiktok_ads: "TikTok Ads", linkedin_ads: "LinkedIn Ads",
  seo: "SEO", smm: "SMM", ppc: "PPC", email_marketing: msg("Email marketing"), crm_marketing: msg("Customer retention"), customerio: "Customer.io", copywriting: msg("Copywriting"), content: msg("Content marketing"), affiliate: msg("Affiliate marketing"),
  influencers: msg("Influencer marketing"), media_buying: msg("Media buying"), semrush: "Semrush", appsflyer: "AppsFlyer", landing_pages: msg("Landing pages"), cro: msg("Conversion optimisation"), crm: "CRM", hubspot: "HubSpot", sales_navigator: "Sales Navigator",
  linkedin: "LinkedIn", cold_calls: msg("Cold calls"), cold_email: msg("Cold emails"), lead_generation: msg("Lead generation"), negotiation: msg("Negotiation"), presentations: msg("Product demos"), b2b: "B2B", recruiting: msg("Recruiting"), sourcing: msg("Sourcing"),
  onboarding: msg("Onboarding"), performance_review: msg("Performance reviews"), hr_admin: msg("HR administration"), comp_ben: msg("Compensation and benefits"), employer_brand: msg("Employer brand"), ats: "ATS", after_effects: "After Effects",
  premiere: "Premiere Pro", indesign: "InDesign", prototyping: msg("Prototyping"), design_systems: msg("Design systems"), ux_research: msg("UX research"), nestjs: "NestJS", html: "HTML", css: "CSS", rabbitmq: "RabbitMQ", networking: msg("Networking"), numpy: "NumPy",
  opencv: "OpenCV", langchain: "LangChain", rag: "RAG", one_c: "1C", sap: "SAP", wordpress: "WordPress",
};
export const skillName = (t: T, k: string): string => (SKILL_NAMES[k] && t(SKILL_NAMES[k])) || k.charAt(0).toUpperCase() + k.slice(1);
const money = (yearly: number) => `$${Math.round(yearly / 12).toLocaleString("en-US")}`;

/** A plain-language report for one person, ready to send after a human check. */
const SOURCE_NAMES: Partial<Record<Job["source"], string>> = { djinni: "Djinni", dou: "DOU", jooble: "Jooble" };
/** Names only the sources that really gave vacancies to this report. */
function sourceNames(t: T, jobs: Job[]): string {
  const names = [...new Set(jobs.map((j) => SOURCE_NAMES[j.source] ?? t("company sites")))];
  return names.length > 1 ? t("{names} and {at}", { names: names.slice(0, -1).join(", "), at: names.at(-1)! }) : names[0] ?? t("our base");
}

export function personReport(
  t: T,
  p: ProofProfile,
  jobs: Job[],
  opts: { now: Date; name?: string; tz?: string; questions?: string[]; top?: number },
): { markdown: string; diagnostic: Diagnostic } {
  const d = diagnose(p, jobs, { now: opts.now, strongAt: 65, top: opts.top ?? 10 });
  const w = whatIfs(t, p, jobs, opts.now);
  const L: string[] = [], name = (k: string) => skillName(t, k);
  L.push(t("# Your job search check-up{name}", { name: opts.name ? `: ${opts.name}` : "" }), "");
  L.push(t("Data as of {numeric}, jobs from {jobs} over the last {windowDays} days. Profile: {targetRoles}.", { numeric: opts.now.toLocaleDateString(t.tag, { timeZone: opts.tz ?? "UTC", day: "2-digit", month: "2-digit", year: "numeric" }), jobs: sourceNames(t, jobs), windowDays: d.windowDays, targetRoles: p.headline ?? p.targetRoles.join(", ") }), "");
  L.push(t("## In short"), "");
  L.push(t("- **{eligible}** of {scanned} jobs published in that time suit you, about {windowDays} a day.", { eligible: d.eligible, scanned: d.scanned, windowDays: (d.eligible / d.windowDays).toFixed(1) }));
  L.push(t("- **{strong}** of them match your experience best. Start there.", { strong: d.strong }));
  if (d.competition) {
    L.push(t("- A typical job from your list already has {x, plural, one{# application} other{# applications}}, so mass mailing won’t work: fewer applications, but closer ones.", { x: d.competition.medianApplications30d }));
  }
  if (d.salary) {
    L.push(t("- Salaries, where they are stated ({sample} jobs): from {p25} to {p75} a month, the middle is {median}.", { sample: d.salary.sample, p25: money(d.salary.p25), p75: money(d.salary.p75), median: money(d.salary.median) }));
  }
  L.push("");
  if (d.best.length) {
    L.push(t("## Where to start"), "", t("| Job | Company | Fit | Signs of life | Applications | Missing |"), "|---|---|---|---|---|---|");
    for (const b of d.best) {
      const s = b.job.signals;
      const resp = replyLine(t, b.job, opts.now.getTime());
      const missing = b.match.missing.map(name).join(", ") || t("nothing");
      L.push(`| [${b.job.title.replace(/\|/g, "/")}](${b.job.url}) | ${b.job.company.replace(/\|/g, "/")} | ${b.match.score} | ${resp} | ${s?.applicationsTotal ?? t("no data")} | ${missing} |`);
    }
    L.push("");
  }
  L.push(...levelSection(t, levelView(p, jobs, opts.now, d.windowDays)));
  if (w.length || d.topGaps.length || d.proveNext.length) {
    L.push(t("## What would widen your choice the most"), "");
    for (const x of w) L.push(t("- **{label}**: {extraJobs, plural, one{# more job} other{# more jobs}} a month.", { label: x.label, extraJobs: x.extraJobs }));
    if (d.topGaps.length) {
      L.push(t("- Skills asked for most often that your CV lacks: {jobs}. If you do have any of them, add them with an example.", { jobs: d.topGaps.map((g) => `${name(g.skill)} (${g.jobs})`).join(", ") }));
    }
    if (d.proveNext.length) {
      L.push(t("- Skills that are only listed in your CV, with no example: {jobs}. One line with a real result for each raises your fit.", { jobs: d.proveNext.map((g) => `${name(g.skill)} (${g.jobs})`).join(", ") }));
    }
    L.push("");
  }
  if (opts.questions?.length) {
    L.push(t("## What to clear up in the CV"), "");
    for (const q of opts.questions) L.push(`- ${q}`);
    L.push("");
  }
  L.push(t("## Plan for this week"), "");
  L.push(t("1. Apply to {best} jobs from the table, starting where the light is on.", { best: Math.min(5, d.best.length) || t("a few") }));
  L.push(t("2. Adapt the CV for each one: true facts only, with numbers."));
  L.push(t("3. Write down who answered, to correct the plan next week."));
  return { markdown: L.join("\n"), diagnostic: d };
}
