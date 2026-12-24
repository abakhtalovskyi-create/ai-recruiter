/** Re-runs the diagnostic on saved jobs (from run.ts) without hitting the boards again. */
import { readFileSync } from "node:fs";
import { diagnose, ghostScore, type Job, type ProofProfile } from "../../packages/core/src/index.js";

const jobs = JSON.parse(readFileSync(process.argv[2] ?? "/tmp/ua-jobs.json", "utf8")) as Job[];
const profiles = JSON.parse(readFileSync(new URL("./profiles.json", import.meta.url), "utf8")) as ProofProfile[];
const now = new Date(process.argv[3] ?? Date.now());

const dj = jobs.filter((j) => j.source === "djinni");
const withApps = dj.filter((j) => j.signals?.applicationsTotal !== undefined);
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : undefined; };
const market = {
  jobs: jobs.length,
  djinni: dj.length,
  dou: jobs.length - dj.length,
  withSalary: jobs.filter((j) => j.salary).length,
  remote: jobs.filter((j) => j.workplace === "remote").length,
  agencyShare: +(dj.filter((j) => j.signals?.agency).length / dj.length).toFixed(2),
  confirmedHiresShare: +(dj.filter((j) => j.signals?.confirmedHires).length / dj.length).toFixed(2),
  englishAsked: Object.fromEntries(["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => [l, dj.filter((j) => j.signals?.englishLevel?.startsWith(l)).length])),
  detailSample: withApps.length,
  medianApplications: med(withApps.map((j) => j.signals!.applicationsTotal!)),
  medianViews: med(withApps.map((j) => j.signals!.viewsTotal!)),
  responseActivity: Object.fromEntries(["Very high", "High", "Medium", "Low", "Very low"].map((l) => [l, withApps.filter((j) => j.signals?.responseActivity === l).length])),
  ghostBands: Object.fromEntries(["low", "medium", "high"].map((b) => [b, jobs.filter((j) => ghostScore(j, { now }).band === b).length])),
};

const personas = profiles.map((p) => {
  const d = diagnose(p, jobs, { now, strongAt: 65, top: 5 });
  return {
    persona: p.headline,
    scanned: d.scanned, eligible: d.eligible, strong: d.strong, ghostShare: d.ghostShare, salary: d.salary, competition: d.competition,
    topGaps: d.topGaps, proveNext: d.proveNext, blockers: d.blockers.slice(0, 5),
    best: d.best.map((b) => ({ company: b.job.company, title: b.job.title, url: b.job.url, score: b.match.score, ghost: b.ghost, applications: b.job.signals?.applicationsTotal, response: b.job.signals?.responseActivity, missing: b.match.missing })),
  };
});
console.log(JSON.stringify({ market, personas }, null, 2));
