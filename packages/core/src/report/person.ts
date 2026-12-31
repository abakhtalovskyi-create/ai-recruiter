import { plural } from "../text.js";
import { levelSection, levelView } from "./level.js";
import { diagnose, type Diagnostic } from "../score/diagnostic.js";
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
export function whatIfs(p: ProofProfile, jobs: Job[], now: Date, windowDays = 30): WhatIf[] {
  const since = now.getTime() - windowDays * 86_400_000;
  const recent = jobs.filter((j) => !j.publishedAt || Date.parse(j.publishedAt) >= since);
  const closed = recent.filter((j) => !match(p, j).eligible);
  const opens = (label: string, q: ProofProfile): WhatIf => {
    const ids = closed.filter((j) => match(q, j).eligible).map((j) => j.id);
    return { label, extraJobs: ids.length, jobs: ids };
  };
  const out: WhatIf[] = [];
  const en = CEFR.indexOf(p.englishLevel ?? "");
  if (en >= 0 && en < CEFR.length - 1) {
    out.push(opens(`Англійська ${CEFR.at(en + 1)} замість ${CEFR.at(en)}`, { ...p, englishLevel: CEFR.at(en + 1) }));
  }
  for (const w of ["hybrid", "onsite"] as Workplace[]) {
    if (p.workplaces.length && !p.workplaces.includes(w)) {
      out.push(opens(w === "hybrid" ? "Готовність до гібриду" : "Готовність працювати в офісі", { ...p, workplaces: [...p.workplaces, w] }));
    }
  }
  return out.filter((x) => x.extraJobs > 0).sort((a, b) => b.extraJobs - a.extraJobs);
}

const SKILL_NAMES: Record<string, string> = {
  cicd: "CI/CD", sql: "SQL", aws: "AWS", gcp: "GCP", llm: "LLM", ab_testing: "A/B-тести", rest: "REST API",
  node: "Node.js", nextjs: "Next.js", postgres: "PostgreSQL", reactnative: "React Native", ml: "Machine learning",
  distributed: "Distributed systems", testing: "Автотести", fastapi: "FastAPI", typescript: "TypeScript", javascript: "JavaScript",
  mysql: "MySQL", bigquery: "BigQuery", graphql: "GraphQL", mongodb: "MongoDB", kubernetes: "Kubernetes", csharp: "C#", cpp: "C++", ios: "iOS", php: "PHP", dbt: "dbt", grpc: "gRPC", powerbi: "Power BI", pytorch: "PyTorch", tensorflow: "TensorFlow",
  testrail: "TestRail", jmeter: "JMeter", devtools: "DevTools", charles: "Charles або Fiddler", test_docs: "Тест-кейси і чек-листи", bug_reports: "Баг-репорти", regression: "Регресійне тестування",
  api_testing: "Тестування API", mobile_testing: "Тестування мобільних", clickup: "ClickUp", ms_project: "MS Project", bpmn: "BPMN", uml: "UML", user_stories: "User stories", cjm: "CJM", custdev: "Дослідження користувачів",
  unit_economics: "Юніт-економіка", risk_management: "Керування ризиками", ga4: "Google Analytics", gtm: "Google Tag Manager", google_ads: "Google Ads", meta_ads: "Meta Ads", tiktok_ads: "TikTok Ads", linkedin_ads: "LinkedIn Ads",
  seo: "SEO", smm: "SMM", ppc: "PPC", email_marketing: "Email-маркетинг", crm_marketing: "Утримання клієнтів", customerio: "Customer.io", copywriting: "Копірайтинг", content: "Контент-маркетинг", affiliate: "Партнерський маркетинг",
  influencers: "Робота з інфлюенсерами", media_buying: "Закупівля реклами", semrush: "Semrush", appsflyer: "AppsFlyer", landing_pages: "Лендинги", cro: "Оптимізація конверсії", crm: "CRM", hubspot: "HubSpot", sales_navigator: "Sales Navigator",
  linkedin: "LinkedIn", cold_calls: "Холодні дзвінки", cold_email: "Холодні листи", lead_generation: "Лідогенерація", negotiation: "Переговори", presentations: "Демо продукту", b2b: "B2B", recruiting: "Рекрутинг", sourcing: "Сорсинг",
  onboarding: "Онбординг", performance_review: "Оцінка ефективності", hr_admin: "Кадрове діловодство", comp_ben: "Компенсації та пільги", employer_brand: "Бренд роботодавця", ats: "ATS", after_effects: "After Effects",
  premiere: "Premiere Pro", indesign: "InDesign", prototyping: "Прототипи", design_systems: "Дизайн-системи", ux_research: "UX-дослідження", nestjs: "NestJS", html: "HTML", css: "CSS", rabbitmq: "RabbitMQ", networking: "Мережі", numpy: "NumPy",
  opencv: "OpenCV", langchain: "LangChain", rag: "RAG", one_c: "1C", sap: "SAP", wordpress: "WordPress",
};
export const skillName = (k: string): string => SKILL_NAMES[k] ?? k.charAt(0).toUpperCase() + k.slice(1);
const money = (yearly: number) => `$${Math.round(yearly / 12).toLocaleString("en-US")}`;

const RESPONSE: Record<string, string> = {
  "Very high": "дуже активно", High: "активно", Medium: "середньо", Low: "рідко", "Very low": "майже ні",
};

/** A plain-language Ukrainian report for one person, ready to send after a human check. */
const SOURCE_NAMES: Partial<Record<Job["source"], string>> = { djinni: "Djinni", dou: "DOU", jooble: "Jooble" };
/** Names only the sources that really gave vacancies to this report. */
function sourceNames(jobs: Job[]): string {
  const names = [...new Set(jobs.map((j) => SOURCE_NAMES[j.source] ?? "сайтів компаній"))];
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} і ${names.at(-1)}` : names[0] ?? "з бази";
}

export function personReport(
  p: ProofProfile,
  jobs: Job[],
  opts: { now: Date; name?: string; questions?: string[]; top?: number },
): { markdown: string; diagnostic: Diagnostic } {
  const d = diagnose(p, jobs, { now: opts.now, strongAt: 65, top: opts.top ?? 10 });
  const w = whatIfs(p, jobs, opts.now);
  const L: string[] = [];
  L.push(`# Діагностика пошуку роботи${opts.name ? `: ${opts.name}` : ""}`, "");
  L.push(`Дані на ${opts.now.toLocaleDateString("uk-UA", { timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", year: "numeric" })}, вакансії ${sourceNames(jobs)} за останні ${d.windowDays} днів. Профіль: ${p.headline ?? p.targetRoles.join(", ")}.`, "");
  L.push("## Коротко", "");
  L.push(`- Тобі ${plural(d.eligible, "підходить", "підходять", "підходить")} **${d.eligible}** ${plural(d.eligible, "вакансія", "вакансії", "вакансій")} з ${d.scanned} опублікованих за цей час, тобто приблизно ${(d.eligible / d.windowDays).toFixed(1)} на день.`);
  L.push(`- З них **${d.strong}** ${plural(d.strong, "збігається", "збігаються", "збігаються")} з твоїм досвідом найкраще, з них і варто почати.`);
  if (d.competition) {
    L.push(`- На типову вакансію з твого списку вже приходить ${d.competition.medianApplications30d} ${plural(d.competition.medianApplications30d, "відгук", "відгуки", "відгуків")}, тому масова розсилка не спрацює: краще менше подач, але точніших.`);
  }
  if (d.salary) {
    L.push(`- Зарплати, де їх вказано (${d.salary.sample} вакансій): від ${money(d.salary.p25)} до ${money(d.salary.p75)} на місяць, середина ${money(d.salary.median)}.`);
  }
  L.push("");
  if (d.best.length) {
    L.push("## З чого почати", "", "| Вакансія | Компанія | Збіг | Рекрутер відповідає | Відгуків | Чого бракує |", "|---|---|---|---|---|---|");
    for (const b of d.best) {
      const s = b.job.signals;
      const resp = s?.responseActivity ? RESPONSE[s.responseActivity] ?? s.responseActivity : "немає даних";
      const missing = b.match.missing.map(skillName).join(", ") || "нічого";
      L.push(`| [${b.job.title.replace(/\|/g, "/")}](${b.job.url}) | ${b.job.company.replace(/\|/g, "/")} | ${b.match.score} | ${resp} | ${s?.applicationsTotal ?? "немає даних"} | ${missing} |`);
    }
    L.push("");
  }
  L.push(...levelSection(levelView(p, jobs, opts.now, d.windowDays)));
  if (w.length || d.topGaps.length || d.proveNext.length) {
    L.push("## Що найбільше розширить вибір", "");
    for (const x of w) L.push(`- **${x.label}**: плюс ${x.extraJobs} ${plural(x.extraJobs, "вакансія", "вакансії", "вакансій")} за місяць.`);
    if (d.topGaps.length) {
      L.push(`- Навички, яких найчастіше просять і яких немає в резюме: ${d.topGaps.map((g) => `${skillName(g.skill)} (${g.jobs})`).join(", ")}. Якщо щось із цього в тебе є, додамо в резюме з прикладом.`);
    }
    if (d.proveNext.length) {
      L.push(`- Навички, які є в резюме лише списком, без прикладу: ${d.proveNext.map((g) => `${skillName(g.skill)} (${g.jobs})`).join(", ")}. Один рядок з реальним результатом для кожної підніме відповідність.`);
    }
    L.push("");
  }
  if (opts.questions?.length) {
    L.push("## Що уточнити в резюме", "");
    for (const q of opts.questions) L.push(`- ${q}`);
    L.push("");
  }
  L.push("## План на цей тиждень", "");
  L.push(`1. Подати на ${Math.min(5, d.best.length) || "кілька"} вакансій з таблиці, починаючи з тих, де рекрутер відповідає активно.`);
  L.push("2. Під кожну адаптувати резюме: лише правдиві факти, з цифрами.");
  L.push("3. Записувати, хто відповів, щоб наступного тижня скоригувати план.");
  return { markdown: L.join("\n"), diagnostic: d };
}
