import "server-only";
import { type BoardSource, type Job, type LightBy, BOARDS, CROWD, OLD_DAYS, SILENT_DAYS, adapters, djinniPosting, ghostScore, isDigital, jobAsks, countryName, isCountry, lightBy, msg, jobPlaces, replyLevel, replyLine, signalText, skillName } from "@air/core";
import { rowToJob, saveJobs } from "@air/db";
import { sql } from "./db";
import { daysSince } from "./market";
import { WORKPLACE, day, salary } from "./ui";
import type { W } from "@/lib/t";
import { getT } from "@/lib/i18n";

export interface Verdict {
  /** Set when the vacancy is in our base, so that a guest can come back to it with a CV. */ id: string | null;
  title: string; company: string; url: string; level: 0 | 1 | 2 | 3; by: LightBy; headline: string; line: string; ahead: number | null;
  facts: { name: string; text: string; good: boolean | null }[]; skills: string[];
}
export type CheckState = { ok: true; v: Verdict } | { ok: false; error: string } | null;

function judge(t: W, j: Job, known = true): Verdict {
  const g = ghostScore(j, { now: new Date() }), level = replyLevel(j), by = lightBy(j), s = j.signals ?? {}, last = daysSince(s.lastRespondedAt), pay = salary(t, j);
  const age = daysSince(j.publishedAt ?? j.firstSeenAt), when = last === 0 ? t("today") : day(t, s.lastRespondedAt);
  const headline = g.band === "high" ? t("There are signs that nobody is hired here")
    : by === "fresh" ? (level === 3 ? t("Worth applying while it’s fresh") : level === 2 ? t("Still open, but the first wave has passed") : level === 1 ? t("Open for too long, don’t count on it") : t("We can’t see when it was opened"))
    : level === 3 ? ((s.applications30d ?? 0) > CROWD ? t("They answer, but the queue is long") : t("Worth applying"))
    : level === 2 ? t("They don’t answer everyone") : level === 1 ? (last != null && last <= 7 ? t("They rarely answer, but the recruiter is active") : last != null && last <= SILENT_DAYS ? t("They rarely answer") : t("They rarely answer, look for better ones"))
      : last != null ? t("No rating yet, last reply {x}", { x: when }) : t("The board doesn’t show yet whether they answer");
  const facts: Verdict["facts"] = [], where = jobPlaces(j);
  if (last != null) facts.push({ name: t("Last reply from the recruiter"), text: when, good: last <= 7 ? true : last > SILENT_DAYS ? false : null });
  if (age != null) facts.push({ name: t("Published"), text: day(t, j.publishedAt ?? j.firstSeenAt), good: age > OLD_DAYS ? false : by === "fresh" && level === 3 ? true : null });
  if (s.confirmedHires) facts.push({ name: t("Hired through this board before"), text: t("yes, confirmed"), good: true });
  facts.push({ name: t("Salary"), text: pay ?? t("not stated"), good: pay ? true : null });
  facts.push({ name: t("Way of working"), text: t(WORKPLACE[j.workplace] ?? msg("Not stated")), good: null });
  const open = where.world ? t("the whole world") : where.regions.length ? where.regions.map((r) => t(r)).join(", ") : j.locations.slice(0, 3).map((l) => (isCountry(l) ? countryName(l, t.tag) : l)).join("; ");
  if (open) facts.push({ name: t("Open to"), text: open, good: where.world || null });
  for (const x of g.signals) if (x.points > 0 && !["age_30", "age_45", "age_90", "slow_responses", "silent"].includes(x.code)) facts.push({ name: t("Mind this"), text: signalText(t, x), good: false });
  return { id: known ? j.id : null, title: j.title, company: j.company, url: j.url, level, by, headline, line: replyLine(t, j), ahead: s.applications30d ?? null, facts, skills: jobAsks(j).required.map((k) => skillName(t, k)).slice(0, 12) };
}

// One small window for everybody: live look-ups go to somebody else's site, so they stay rare.
const hits: number[] = [];
const allowed = () => {
  const now = Date.now();
  while (hits.length && now - hits[0]! > 60_000) hits.shift();
  return hits.length < 20 && !!hits.push(now);
};
const AGENT = { "user-agent": "Mozilla/5.0 (compatible; job-search-assistant)" };

/** Company career pages on the three services that publish an open feed: "jobs.lever.co/acme/<id>". */
const PAGES: [BoardSource, RegExp][] = [
  ["greenhouse", /(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/([\w-]{1,60})\/jobs\/(\d{5,20})/i],
  ["lever", /jobs\.lever\.co\/([\w.-]{1,60})\/([0-9a-f-]{36})/i],
  ["ashby", /jobs\.ashbyhq\.com\/([\w.%-]{1,80})\/([0-9a-f-]{36})/i],
];

/** Lever and Ashby don't say who the board belongs to: our list knows, otherwise the address itself, "acme-labs" as "Acme Labs". */
const nameOf = (source: BoardSource, board: string) => BOARDS.find((b) => b.source === source && b.board === board)?.company ?? board.replace(/[-_]+/g, " ").replace(/(^|\s)\p{Ll}/gu, (x) => x.toUpperCase());

/** Reads one job by its address: from our base, or live when we have not seen it yet. */
export async function checkVacancy(input: string): Promise<CheckState> {
  const t = await getT(), link = input.trim(), busy = { ok: false, error: t("Too many checks right now. Try again in a minute") } as const, gone = { ok: false, error: t("We couldn’t read this job. It may be closed already") } as const;
  for (const [source, re] of PAGES) {
    const m = re.exec(link);
    if (!m) continue;
    const board = decodeURIComponent(m[1]!), id = m[2]!;
    const [row] = await sql`select * from jobs where source = ${source} and external_id = ${id} and closed_at is null`;
    if (row) return { ok: true, v: judge(t, rowToJob(row as never)) };
    if (!allowed()) return busy;
    try {
      const jobs = await adapters[source]({ board, ...(source !== "greenhouse" && { company: nameOf(source, board) }) }, (url) => fetch(url, { signal: AbortSignal.timeout(12_000), headers: AGENT }));
      const job = jobs.find((j) => j.externalId.toLowerCase() === id.toLowerCase());
      if (!job) return gone;
      // Kept, so that the person can come back to it with a CV.
      const ours = isDigital(job.title);
      if (ours) await saveJobs(sql, [job]);
      return { ok: true, v: judge(t, job, ours) };
    } catch { return gone; }
  }
  const m = link.match(/djinni\.co\/(?:[a-z]{2}\/)?jobs\/(\d{3,9})(-[\w-]{1,200})?/i);
  if (!m) {
    // Jobs from other sites are judged from what we have: the home page offers them as examples too.
    const [known] = /^https?:\/\//i.test(link) ? await sql`select * from jobs where url = ${link} and closed_at is null limit 1` : [];
    if (known) return { ok: true, v: judge(t, rowToJob(known as never)) };
  }
  if (!m) return { ok: false, error: t("Paste a link to a job on Greenhouse, Lever, Ashby or Djinni") };
  const [row] = await sql`select * from jobs where source = 'djinni' and external_id = ${m[1]!}`;
  if (row?.signals?.responseActivity) return { ok: true, v: judge(t, rowToJob(row as never)) };
  const path = row ? new URL(row.url as string).pathname : m[2] ? `/jobs/${m[1]}${m[2]}/` : null;
  if (!path) return { ok: false, error: t("Copy the whole address of the job, with the name after the number") };
  if (!allowed()) return row ? { ok: true, v: judge(t, rowToJob(row as never)) } : busy;
  try {
    const res = await fetch(`https://djinni.co${path}`, { signal: AbortSignal.timeout(8000), headers: AGENT, redirect: "error" });
    const job = res.ok ? djinniPosting(await res.text(), new Date()) : undefined;
    if (job) return { ok: true, v: judge(t, job, false) };
  } catch { /* falls through to what we know */ }
  return row ? { ok: true, v: judge(t, rowToJob(row as never)) } : gone;
}

/** A ready answer for the first page, so a guest sees what a check gives before pasting anything. */
export async function sampleCheck(id: string): Promise<Verdict | null> {
  const t = await getT();
  const [row] = await sql`select * from jobs where id = ${id}`;
  return row ? judge(t, rowToJob(row as never)) : null;
}
