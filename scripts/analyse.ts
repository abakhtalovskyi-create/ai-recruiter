/**
 * Runs the deep read for a made-up person against the live jobs and prints it with everything the
 * check dropped. Nothing is written. Use it after changing the prompt or the model:
 *   DATABASE_URL=... npx tsx scripts/analyse.ts [uk|en]
 */
import { type Need, type ProofProfile, ANALYSIS_SYSTEM, analysisPrompt, guardAnalysis, neighbours, rankJobs, toLocale } from "../packages/core/src/index.js";
import { connect, openJobs } from "../packages/db/src/index.js";
import { analyst } from "../apps/worker/src/analysis.js";

const fact = (id: string, kind: "role" | "achievement" | "project", text: string) => ({ id, kind, text, evidence: [{ type: "cv" as const, ref: text }], confirmed: true });
const profile: ProofProfile = {
  userId: "sample", headline: "Manual QA engineer", targetRoles: ["Manual QA"], seniority: "mid", yearsExperience: 4, englishLevel: "B1", languages: ["uk"],
  skills: [["Manual testing", "manual_testing", "f1"], ["Postman", "postman", "f2"], ["SQL", "sql", "f2"], ["Python", "python", "f3"]].map(([name, key, f]) => ({ name: name!, key: key!, proof: [f!] })),
  facts: [fact("f1", "role", "Manual QA at an online shop, 2022-2026, alone on the checkout and returns"), fact("f2", "achievement", "Checked the payments API in Postman and the data in SQL, found 40 defects before the release"), fact("f3", "project", "Wrote a Python script that compares two price lists and saves the team 3 hours a week")],
  locations: [], workplaces: ["remote"], workAuthorization: ["UA"],
};
const need: Need = { why: "fading", by: 12, hours: 6, open: "near", matters: ["growth", "stable"], never: "" };
const sql = connect(), now = new Date(), jobs = await openJobs(sql, { days: 30 });
await sql.end();
const { own, others } = neighbours(profile, jobs, now, 5), input = { profile, need, own, others, jobs: rankJobs(profile, jobs, { now }).slice(0, 12).map((x) => x.job), search: { sent: 14, answered: 1, talks: 0, offers: 0 }, done: [], locale: toLocale(process.argv[2]) };
if (process.argv.includes("--prompt")) { console.log(ANALYSIS_SYSTEM, "\n\n", analysisPrompt(input)); process.exit(0); }
const run = await analyst();
if (!run) { console.error("No model: set CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY"); process.exit(1); }
const at = Date.now(), out = await run(input);
const g = guardAnalysis(input, out), texts = g.dropped.map((d) => { const [, k, n] = /^(\w+)(?:\[(\d+)\])?$/.exec(d)!, v = (out as Record<string, any>)[k!]; return { part: d, was: n ? v[Number(n)] : v }; });
console.log(JSON.stringify({ seconds: Math.round((Date.now() - at) / 1000), analysis: g.analysis, dropped: texts }, null, 2));
