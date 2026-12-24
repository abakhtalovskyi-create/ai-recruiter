/**
 * Live diagnostic against real public ATS boards.
 *   pnpm tsx scripts/diagnose.ts scripts/boards.json scripts/sample-profile.json
 */
import { readFileSync } from "node:fs";
import { crawl, diagnose, type ProofProfile, type Source } from "../packages/core/src/index.js";

const [boardsPath = "scripts/boards.json", profilePath = "scripts/sample-profile.json"] = process.argv.slice(2);
const boards = JSON.parse(readFileSync(boardsPath, "utf8")) as { source: Source; board: string; company?: string }[];
const profile = JSON.parse(readFileSync(profilePath, "utf8")) as ProofProfile;

const t0 = Date.now();
const { jobs, errors } = await crawl(boards, (u) => fetch(u, { headers: { "user-agent": "ai-recruiter-research/0.1" } }));
const d = diagnose(profile, jobs, { now: new Date() });
console.log(JSON.stringify({ boards: boards.length, jobsCrawled: jobs.length, errors, ms: Date.now() - t0, diagnostic: { ...d, best: d.best.map((b) => ({ company: b.job.company, title: b.job.title, url: b.job.url, score: b.match.score, ghost: b.ghost, missing: b.match.missing })) } }, null, 2));
