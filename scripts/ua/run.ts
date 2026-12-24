/**
 * Ukrainian market test: crawl Djinni (list pages) + DOU (RSS), run the diagnostic
 * for sample personas, enrich eligible Djinni jobs with views/applications.
 *   NODE_USE_ENV_PROXY=1 pnpm tsx scripts/ua/run.ts > out.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { diagnose, djinni, dou, match, normalise, parseDjinniDetail, type Fetch, type Job, type ProofProfile } from "../../packages/core/src/index.js";

const UA_HEADERS = { "user-agent": "Mozilla/5.0 (compatible; ai-recruiter-research/0.1)" };
const http: Fetch = (u) => fetch(u, { headers: UA_HEADERS });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.error(new Date().toISOString().slice(11, 19), ...a);

const DJINNI = ["Python", "JavaScript", "React.js", "Node.js", "Fullstack", "QA", "QA Automation", "Product Manager", "Product Owner"];
const DOU = ["Python", "Front End", "Node.js", "QA", "Product Manager"];

const profiles = JSON.parse(readFileSync(new URL("./profiles.json", import.meta.url), "utf8")) as ProofProfile[];
const now = new Date();

const jobs: Job[] = [];
for (const k of DJINNI) {
  try {
    const got = await djinni({ primaryKeyword: k, pages: 10, delayMs: 1200 }, http);
    log("djinni", k, got.length);
    jobs.push(...got);
  } catch (e) { log("djinni fail", k, String(e)); }
  await sleep(1200);
}
for (const c of DOU) {
  try {
    const got = await dou({ category: c }, http);
    log("dou", c, got.length);
    jobs.push(...got);
  } catch (e) { log("dou fail", c, String(e)); }
  await sleep(1200);
}

// One posting can sit under several keywords, and on both boards.
const key = (j: Job) => `${normalise(j.company).replace(/\W/g, "")}|${normalise(j.title).replace(/\W/g, "")}`;
const byId = new Map(jobs.map((j) => [j.id, j]));
const byKey = new Map<string, Job>();
let crossPosted = 0;
for (const j of byId.values()) {
  const k = key(j), prev = byKey.get(k);
  if (!prev) byKey.set(k, j);
  else { if (prev.source !== j.source) crossPosted++; if (j.source === "djinni" && prev.source !== "djinni") byKey.set(k, j); }
}
const unique = [...byKey.values()];
log("unique", unique.length, "raw", byId.size, "cross-posted", crossPosted);

// Details (publish date, views, applications) only for Djinni jobs some persona is eligible for.
const wanted = unique.filter((j) => j.source === "djinni" && profiles.some((p) => match(p, j).eligible));
log("details for", wanted.length);
for (const j of wanted) {
  await sleep(1000);
  try {
    const r = await http(j.url);
    if (!r.ok) continue;
    const d = parseDjinniDetail(await r.text(), now);
    j.publishedAt = d.publishedAt ?? j.publishedAt;
    const { publishedAt: _p, ...sig } = d;
    j.signals = { ...j.signals, ...sig };
  } catch { /* skip */ }
}

writeFileSync("/tmp/ua-jobs.json", JSON.stringify(unique));
const out = profiles.map((p) => {
  const d = diagnose(p, unique, { now, strongAt: 65, top: 8 });
  return {
    persona: p.headline,
    ...d,
    best: d.best.map((b) => ({ company: b.job.company, title: b.job.title, url: b.job.url, source: b.job.source, score: b.match.score, ghost: b.ghost, missing: b.match.missing, applications30d: b.job.signals?.applications30d })),
  };
});
console.log(JSON.stringify({ crawledAt: now.toISOString(), raw: byId.size, unique: unique.length, crossPosted, bySource: { djinni: unique.filter((j) => j.source === "djinni").length, dou: unique.filter((j) => j.source === "dou").length }, withSalary: unique.filter((j) => j.salary).length, personas: out }, null, 2));
