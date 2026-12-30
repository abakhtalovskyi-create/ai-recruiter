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
  ab_testing: ["a/b testing", "ab testing", "experimentation"],
  security: ["security", "appsec"],
  testing: ["unit testing", "tdd", "jest", "pytest", "cypress", "playwright"],
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Short, ambiguous aliases ("go", "ts", "js", "ml") only count when written in a skills-like context.
const AMBIGUOUS = new Set(["go", "ts", "js", "ml", "rust", "swift", "java", "spark", "security"]);

const PATTERNS: [string, RegExp, boolean][] = Object.entries(SKILLS).flatMap(([key, aliases]) =>
  aliases.map((a) => [key, new RegExp(`(?<![\\w+#.])${escape(a)}(?![\\w+#])`, "i"), AMBIGUOUS.has(a)] as [string, RegExp, boolean]),
);

/** Finds canonical skill keys in free text. */
export function extractSkills(text: string): string[] {
  const t = normalise(text);
  const found = new Set<string>();
  for (const [key, re, ambiguous] of PATTERNS) {
    if (found.has(key)) continue;
    if (!ambiguous) {
      if (re.test(t)) found.add(key);
      continue;
    }
    // e.g. "Go," inside "experience with Python, Go, and Rust" — require a neighbouring list separator.
    const m = new RegExp(`(?:^|[,/(•\\n]|\\band\\b|\\bor\\b|with|in)\\s*${re.source}\\s*(?:[,/)\\n.]|\\band\\b|\\bor\\b|$)`, "im");
    if (key === "go" ? /\bgolang\b/i.test(t) || m.test(t) : m.test(t)) found.add(key);
  }
  return [...found].sort();
}

/** Where skills stand in a text, in order and without overlaps: for highlighting a CV the moment it is uploaded. */
export function skillSpans(text: string): { key: string; start: number; end: number }[] {
  const have = new Set(extractSkills(text)), all: { key: string; start: number; end: number }[] = [];
  for (const [key, re] of PATTERNS) {
    if (!have.has(key)) continue;
    for (const m of text.matchAll(new RegExp(re.source, "gi"))) all.push({ key, start: m.index, end: m.index + m[0].length });
  }
  let last = -1;
  return all.sort((a, b) => a.start - b.start || b.end - a.end).filter((x) => x.start >= last && (last = x.end) > 0);
}

/**
 * Splits a job description into required vs nice-to-have skills using the
 * section headings employers commonly use. Falls back to "all required".
 */
export function requiredAndNice(description: string): { required: string[]; nice: string[] } {
  const niceHead = /(nice to have|bonus points|preferred|pluses|plus if|good to have|it'?s a plus|extra credit)/i;
  const idx = description.search(niceHead);
  if (idx < 0) return { required: extractSkills(description), nice: [] };
  const required = extractSkills(description.slice(0, idx));
  const nice = extractSkills(description.slice(idx)).filter((s) => !required.includes(s));
  return { required, nice };
}
