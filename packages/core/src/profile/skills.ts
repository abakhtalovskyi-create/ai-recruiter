import { normalise } from "../text.js";

/**
 * Canonical digital skills with their aliases. Kept small and explicit on purpose:
 * the matcher must be explainable ("you have 6 of 8 required skills"), so every
 * hit maps to a key a human can read. Extend by data, not by code.
 */
export const SKILLS: Record<string, string[]> = {
  typescript: ["typescript", "ts"],
  javascript: ["javascript", "js", "ecmascript"],
  react: ["react", "react.js", "reactjs"],
  nextjs: ["next.js", "nextjs"],
  vue: ["vue", "vue.js", "vuejs"],
  angular: ["angular"],
  node: ["node", "node.js", "nodejs"],
  python: ["python"],
  django: ["django"],
  fastapi: ["fastapi"],
  flask: ["flask"],
  go: ["golang", "go"],
  rust: ["rust"],
  java: ["java"],
  kotlin: ["kotlin"],
  swift: ["swift"],
  csharp: ["c#", "csharp", ".net", "dotnet"],
  cpp: ["c++", "cpp"],
  ruby: ["ruby"],
  rails: ["rails", "ruby on rails"],
  php: ["php"],
  laravel: ["laravel"],
  scala: ["scala"],
  elixir: ["elixir"],
  sql: ["sql"],
  postgres: ["postgres", "postgresql"],
  mysql: ["mysql"],
  mongodb: ["mongodb", "mongo"],
  redis: ["redis"],
  kafka: ["kafka"],
  graphql: ["graphql"],
  rest: ["rest api", "restful", "rest apis"],
  grpc: ["grpc"],
  aws: ["aws", "amazon web services"],
  gcp: ["gcp", "google cloud"],
  azure: ["azure"],
  docker: ["docker"],
  kubernetes: ["kubernetes", "k8s"],
  terraform: ["terraform"],
  cicd: ["ci/cd", "continuous integration", "github actions", "gitlab ci", "jenkins"],
  linux: ["linux"],
  microservices: ["microservices", "microservice"],
  distributed: ["distributed systems"],
  spark: ["spark", "pyspark"],
  airflow: ["airflow"],
  dbt: ["dbt"],
  snowflake: ["snowflake"],
  bigquery: ["bigquery"],
  pandas: ["pandas"],
  ml: ["machine learning", "ml"],
  llm: ["llm", "llms", "large language models", "generative ai", "genai"],
  pytorch: ["pytorch"],
  tensorflow: ["tensorflow"],
  ios: ["ios"],
  android: ["android"],
  reactnative: ["react native"],
  flutter: ["flutter"],
  figma: ["figma"],
  tableau: ["tableau"],
  powerbi: ["power bi", "powerbi"],
  looker: ["looker"],
  excel: ["excel"],
  ab_testing: ["a/b testing", "ab testing", "a/b tests", "split testing", "experimentation platform", "growth experiments"],
  security: ["security", "appsec"],
  testing: ["unit testing", "unit tests", "tdd", "jest", "pytest", "cypress", "playwright"],
  // Testing
  selenium: ["selenium", "webdriver"],
  appium: ["appium"],
  postman: ["postman"],
  swagger: ["swagger", "openapi"],
  jmeter: ["jmeter"],
  testrail: ["testrail", "qase", "zephyr", "xray"],
  charles: ["charles", "charles proxy", "fiddler", "proxyman"],
  devtools: ["devtools", "dev tools"],
  test_docs: ["test cases", "test case", "test plans", "test plan", "checklists", "check lists", "test documentation", "тест-кейси", "тест-кейсів", "чек-листи", "чек-листів", "тестова документація", "тестової документації", "тестову документацію"],
  bug_reports: ["bug reports", "bug report", "bug reporting", "баг-репорти", "баг-репортів", "bug tracking"],
  regression: ["regression", "регресійне", "регресійного", "smoke"],
  api_testing: ["api testing", "тестування api", "rest api testing"],
  mobile_testing: ["mobile testing", "тестування мобільних"],
  // Everyday work tools
  jira: ["jira"],
  confluence: ["confluence"],
  notion: ["notion"],
  trello: ["trello"],
  asana: ["asana"],
  clickup: ["clickup", "click up"],
  git: ["git", "github", "gitlab"],
  // Management and analysis
  scrum: ["scrum"],
  kanban: ["kanban"],
  agile: ["agile"],
  waterfall: ["waterfall"],
  ms_project: ["ms project", "microsoft project"],
  bpmn: ["bpmn"],
  uml: ["uml"],
  user_stories: ["user stories", "user story"],
  roadmap: ["roadmap", "roadmaps", "роадмап", "дорожню карту", "дорожньої карти"],
  backlog: ["backlog", "беклог", "беклогу", "беклогом"],
  cjm: ["cjm", "customer journey"],
  custdev: ["custdev", "customer development", "user interviews", "customer interviews", "user research"],
  unit_economics: ["unit economics", "юніт-економіка", "юніт-економіки", "юніт-економіку"],
  risk_management: ["risk management", "управління ризиками"],
  // Data
  amplitude: ["amplitude"],
  mixpanel: ["mixpanel"],
  ga4: ["ga4", "google analytics"],
  gtm: ["gtm", "google tag manager"],
  // Marketing
  google_ads: ["google ads", "adwords", "google adwords"],
  meta_ads: ["meta ads", "facebook ads", "meta ads manager", "facebook ads manager", "ads manager", "instagram ads"],
  tiktok_ads: ["tiktok ads"],
  linkedin_ads: ["linkedin ads"],
  seo: ["seo"],
  smm: ["smm", "social media marketing", "social media"],
  ppc: ["ppc"],
  email_marketing: ["email marketing", "email campaigns", "email-маркетинг", "email маркетинг", "email-розсилки"],
  crm_marketing: ["retention", "lifecycle marketing", "customer lifecycle"],
  customerio: ["customer.io", "customerio"],
  klaviyo: ["klaviyo"],
  mailchimp: ["mailchimp"],
  braze: ["braze"],
  copywriting: ["copywriting", "копірайтинг", "копірайтингу"],
  content: ["content marketing", "content strategy", "content plan", "контент-план", "контент-плану", "контент-маркетинг"],
  affiliate: ["affiliate", "affiliates", "affiliate marketing"],
  influencers: ["influencer marketing", "influencers", "influencer", "інфлюенсери", "інфлюенсерів", "інфлюенсерами"],
  media_buying: ["media buying", "медіабаїнг"],
  ahrefs: ["ahrefs"],
  semrush: ["semrush"],
  appsflyer: ["appsflyer"],
  landing_pages: ["landing pages", "landing page", "лендинги", "лендингів"],
  cro: ["conversion rate optimization", "cro"],
  // Sales and customers
  crm: ["crm"],
  hubspot: ["hubspot"],
  salesforce: ["salesforce"],
  pipedrive: ["pipedrive"],
  zoho: ["zoho"],
  apollo: ["apollo", "apollo.io"],
  sales_navigator: ["sales navigator", "linkedin sales navigator"],
  linkedin: ["linkedin"],
  upwork: ["upwork"],
  cold_calls: ["cold calls", "cold calling", "cold call", "холодні дзвінки", "холодних дзвінків"],
  cold_email: ["cold email", "cold emails", "cold emailing", "cold outreach", "outreach", "email outreach"],
  lead_generation: ["lead generation", "lead gen", "лідогенерація", "лідогенерації", "лідогенерацію"],
  negotiation: ["negotiation", "negotiations", "переговори", "переговорів", "ведення переговорів"],
  presentations: ["product demos", "product demo", "sales presentations"],
  b2b: ["b2b"],
  zendesk: ["zendesk"],
  intercom: ["intercom"],
  // HR
  recruiting: ["recruiting", "recruitment", "full-cycle recruiting", "рекрутинг", "рекрутингу", "підбір персоналу", "підбору персоналу"],
  sourcing: ["sourcing", "сорсинг", "сорсингу", "boolean search"],
  onboarding: ["onboarding", "онбординг", "онбордингу", "адаптація", "адаптації"],
  performance_review: ["performance review", "performance reviews", "performance management"],
  hr_admin: ["кадрове діловодство", "кадрового діловодства", "hr administration", "трудове законодавство", "трудового законодавства", "labor law", "labour law"],
  comp_ben: ["c&b", "compensation and benefits", "compensation & benefits"],
  employer_brand: ["employer branding", "employer brand", "бренд роботодавця", "бренду роботодавця"],
  ats: ["ats", "applicant tracking system"],
  // Design
  photoshop: ["photoshop"],
  illustrator: ["illustrator"],
  after_effects: ["after effects"],
  premiere: ["premiere", "premiere pro"],
  canva: ["canva"],
  sketch: ["sketch"],
  blender: ["blender"],
  indesign: ["indesign"],
  prototyping: ["prototyping", "prototypes", "wireframes", "wireframing", "прототипи", "прототипів", "вайрфрейми"],
  design_systems: ["design system", "design systems", "дизайн-система", "дизайн-системи", "дизайн-систему"],
  ux_research: ["ux research", "usability testing", "usability"],
  // More engineering that titles and descriptions name
  spring: ["spring", "spring boot"],
  nestjs: ["nestjs", "nest.js"],
  symfony: ["symfony"],
  wordpress: ["wordpress"],
  html: ["html", "html5"],
  css: ["css", "css3", "scss", "sass"],
  tailwind: ["tailwind", "tailwindcss"],
  unity: ["unity"],
  unreal: ["unreal", "unreal engine"],
  ansible: ["ansible"],
  helm: ["helm"],
  prometheus: ["prometheus"],
  grafana: ["grafana"],
  elasticsearch: ["elasticsearch", "opensearch", "elk"],
  rabbitmq: ["rabbitmq"],
  bash: ["bash", "shell scripting"],
  networking: ["tcp/ip", "networking"],
  numpy: ["numpy"],
  opencv: ["opencv"],
  langchain: ["langchain", "langgraph"],
  rag: ["rag"],
  one_c: ["1c", "1с"],
  sap: ["sap"],
  odoo: ["odoo"],
};

/** Short names that mean something else just as often: GTM is also "go to market". They count only next to words of the same trade. */
const NEEDS: Record<string, RegExp> = { gtm: /tag manager|google analytics|\bga4\b|google ads|looker studio/i };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Short, ambiguous aliases ("go", "ts", "js", "ml") only count when written in a skills-like context.
const AMBIGUOUS = new Set(["go", "ts", "js", "ml", "rust", "swift", "java", "spark", "security", "sketch", "apollo", "retention", "notion", "cro", "ats", "rag", "networking", "unity", "spring", "helm", "bash"]);

const whole = (a: string) => `(?<![\\w\\p{L}+#.])${escape(a)}(?![\\w\\p{L}+#])`;
interface Pattern { key: string; re: RegExp; ambiguous: boolean; alias: string; raw: string }
const PATTERNS: Pattern[] = Object.entries(SKILLS).flatMap(([key, aliases]) =>
  // The text is compared without accents, and so are the names: "й" and "ї" lose theirs too.
  aliases.map((a) => ({ key, re: new RegExp(whole(normalise(a)), "iu"), ambiguous: AMBIGUOUS.has(a), alias: normalise(a), raw: whole(a) })),
);

/** Finds canonical skill keys in free text. */
export function extractSkills(text: string): string[] {
  const t = normalise(text);
  const found = new Set<string>();
  for (const { key, re, ambiguous, alias } of PATTERNS) {
    if (found.has(key) || !t.includes(alias) || (NEEDS[key] && !NEEDS[key].test(t))) continue; // the plain search first: it is many times faster
    if (!ambiguous) {
      if (re.test(t)) found.add(key);
      continue;
    }
    // e.g. "Go," inside "experience with Python, Go, and Rust" — require a neighbouring list separator.
    const m = new RegExp(`(?:^|[,/(•\\n]|\\band\\b|\\bor\\b|with|in)\\s*${re.source}\\s*(?:[,/)\\n.]|\\band\\b|\\bor\\b|$)`, "imu");
    if (key === "go" ? /\bgolang\b/i.test(t) || m.test(t) : m.test(t)) found.add(key);
  }
  return [...found].sort();
}

/** Where skills stand in a text, in order and without overlaps: for highlighting a CV the moment it is uploaded. */
export function skillSpans(text: string): { key: string; start: number; end: number }[] {
  const have = new Set(extractSkills(text)), all: { key: string; start: number; end: number }[] = [];
  for (const { key, raw } of PATTERNS) {
    if (!have.has(key)) continue;
    for (const m of text.matchAll(new RegExp(raw, "giu"))) all.push({ key, start: m.index, end: m.index + m[0].length });
  }
  let last = -1;
  return all.sort((a, b) => a.start - b.start || b.end - a.end).filter((x) => x.start >= last && (last = x.end) > 0);
}

/**
 * Splits a job description into required vs nice-to-have skills using the
 * section headings employers commonly use. Falls back to "all required".
 */
export function requiredAndNice(description: string): { required: string[]; nice: string[] } {
  const niceHead = /(nice to have|bonus points|preferred|pluses|plus if|good to have|it'?s a plus|extra credit|would be (?:a )?plus|as a plus|буде плюсом|буде перевагою|стане перевагою|як перевага|перевагою буде|додатковою перевагою|бажано|плюсом буде|будет плюсом)/i;
  const idx = description.search(niceHead);
  if (idx < 0) return { required: extractSkills(description), nice: [] };
  const required = extractSkills(description.slice(0, idx));
  const nice = extractSkills(description.slice(idx)).filter((s) => !required.includes(s));
  return { required, nice };
}
