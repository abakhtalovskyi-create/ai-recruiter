/** Fills in Djinni job-page stats for saved jobs that lack them. Polite: one request per second. */
import { readFileSync, writeFileSync } from "node:fs";
import { parseDjinniDetail, type Job } from "../../packages/core/src/index.js";
const path = process.argv[2] ?? "/tmp/ua-jobs.json";
const jobs = JSON.parse(readFileSync(path, "utf8")) as Job[];
const now = new Date();
const todo = jobs.filter((j) => j.source === "djinni" && j.signals?.viewsTotal === undefined);
console.error("enriching", todo.length);
let i = 0;
for (const j of todo) {
  await new Promise((r) => setTimeout(r, 1000));
  try {
    const r = await fetch(j.url, { headers: { "user-agent": "Mozilla/5.0 (compatible; ai-recruiter-research/0.1)" } });
    if (!r.ok) continue;
    const { publishedAt, ...sig } = parseDjinniDetail(await r.text(), now);
    j.publishedAt = publishedAt ?? j.publishedAt;
    j.signals = { ...j.signals, ...sig };
  } catch { /* skip */ }
  if (++i % 50 === 0) { console.error(i); writeFileSync(path, JSON.stringify(jobs)); }
}
writeFileSync(path, JSON.stringify(jobs));
