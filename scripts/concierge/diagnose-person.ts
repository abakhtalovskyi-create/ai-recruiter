/**
 * Concierge diagnostic for one real person.
 *   pnpm tsx scripts/concierge/diagnose-person.ts <extraction.json> <prefs.json> [jobs.json] > report.md
 * extraction.json: CvExtraction (from extractCv(), or filled by hand from the CV).
 * prefs.json: { "name": "...", "workplaces": ["remote"], "workAuthorization": ["UA"], "locale": "uk" }
 */
import { readFileSync } from "node:fs";
import { CvExtraction, checkLines, isLocale, personReport, toProfile, translator, type Job } from "../../packages/core/src/index.js";

const [xPath, prefsPath, jobsPath = "/tmp/ua-jobs.json"] = process.argv.slice(2);
if (!xPath || !prefsPath) throw new Error("usage: diagnose-person.ts <extraction.json> <prefs.json> [jobs.json]");
const x = CvExtraction.parse(JSON.parse(readFileSync(xPath, "utf8")));
const prefs = JSON.parse(readFileSync(prefsPath, "utf8"));
const jobs = JSON.parse(readFileSync(jobsPath, "utf8")) as Job[];
const crawled = jobs.map((j) => j.lastSeenAt ?? j.updatedAt ?? j.publishedAt).filter(Boolean).sort().at(-1);
const now = prefs.now ? new Date(prefs.now) : crawled ? new Date(crawled) : new Date();

const profile = toProfile(prefs.name ?? "person", x, prefs);
// Facts quote the CV verbatim, so for the diagnostic treat them as confirmed; the person still confirms before any application.
profile.facts = profile.facts.map((f) => ({ ...f, confirmed: true }));
const ledger = checkLines(profile, profile.facts.map((f) => ({ text: f.text, factIds: [f.id] })));
if (ledger.length) console.error("fact ledger issues:", ledger);

const { markdown } = personReport(translator(isLocale(prefs.locale) ? prefs.locale : "en"), profile, jobs, { now, name: prefs.name, questions: x.gaps_to_ask });
console.log(markdown);
