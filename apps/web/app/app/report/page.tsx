import type { Metadata } from "next";
import Link from "next/link";
import { type Blocker, type ReplyLevel, replyLevel, type CvExtraction, diagnose, levelView, match, money, skillName, whatIfs, yearsText } from "@air/core";
import { listApplications, loadProfile } from "@air/db";
import { Market } from "@/components/pictures";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { currentJobs } from "@/lib/jobs";
import { rankedFor } from "@/lib/ranked";
import { toRow } from "@/lib/rows";
import { SENIORITY, num } from "@/lib/ui";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { prefValues } from "@/lib/cv-view";
import { getT, here } from "@/lib/i18n";
import type { W } from "@/lib/t";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Report") });
const WHY: Record<Blocker, string> = { format: msg("another way of working"), level: msg("another level"), english: msg("better English needed"), country: msg("another country"), salary: msg("salary too low"), role: msg("another job title"), city: msg("another city"), speech: msg("another language") };
const ORDER: Blocker[] = ["english", "speech", "format", "level", "salary", "city", "country", "role"];
/** A wish in euros gets an answer in euros, by the period their country names pay in. */
const pay = (t: W, y: number, c: string, yearly: boolean) => money(Math.round((yearly ? y : y / 12) / 50) * 50, c, t.tag);

export default async function Report() {
  const t = await getT();
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return <div className="page"><div className="head"><h1>{t("Report")}</h1></div><div className="blank"><h2>{t("CV first")}</h2><p>{t("The report compares you with all open jobs. For that we need your CV and at least a few confirmed facts.")}</p><Link className="btn" href="/app">{t("Continue")}</Link></div></div>;
  const jobs = await currentJobs();
  if (!jobs.length) return <div className="page"><div className="head"><h1>{t("Report")}</h1></div><div className="blank"><h2>{t("Still collecting jobs")}</h2><p>{t("There’s nothing to compare with yet. Look in again in a few hours.")}</p></div></div>;

  const now = new Date(), mine = confirmedOnly(p), d = diagnose(mine, jobs, { now, strongAt: 65 });
  const [{ items, decisions }, apps, [x]] = await Promise.all([rankedFor(p), listApplications(sql, user.id), sql<{ extraction: CvExtraction | null }[]>`select extraction from cv_uploads where user_id = ${user.id} and extraction is not null order by created_at desc limit 1`]);
  // The same count as on the first page and in the list: without what is sent and what the person hid.
  const sent = new Set(apps.map((a) => a.jobId)), rows = items.filter((i) => decisions.get(i.job.id)?.decision !== "skip" && !sent.has(i.job.id)).map((i) => toRow(t, i)), start = rows.filter((r) => r.tier === "start"), fits = rows.filter((r) => r.tier !== "maybe").length, partly = rows.length - fits;
  const fit = new Set(rows.map((r) => r.id)), done: string[] = [], why = new Map<Blocker, string[]>(), level: Record<string, ReplyLevel> = {};
  for (const j of jobs) {
    if (fit.has(j.id)) { level[j.id] = replyLevel(j); continue; }
    const m = match(mine, j, { quick: true });
    if (m.eligible) { done.push(j.id); continue; }
    const kinds = m.blockers.map((b) => b.kind), k = [...ORDER].reverse().find((o) => kinds.includes(o))!;
    why.set(k, [...(why.get(k) ?? []), j.id]);
  }
  const ifs = whatIfs(t, mine, jobs, now).map((w) => ({ label: w.label, ids: w.jobs })).filter((w) => w.ids.length);
  for (const j of jobs) if (ifs.some((w) => w.ids.includes(j.id))) level[j.id] = replyLevel(j);
  const yearly = prefValues(p, "", (await here()).country).yearly, lv = levelView(mine, jobs, now), questions = x?.extraction?.gaps_to_ask ?? [], maxGap = Math.max(1, ...d.topGaps.map((g) => g.jobs));
  const plan = [
    start.length ? { t: t("{start2, plural, one{Apply to the one} other{Apply to {start} of the {start2}}} where the light is on", { start: Math.min(5, start.length), start2: start.length }), n: t("One a day, with its own text for each."), href: "/app/jobs", b: t("To the list") } : { t: t("Apply to the 5 jobs with the best match"), n: t("Where you fit, the light is dimmer or the queue is long. Start with the best match."), href: "/app/jobs", b: t("To the list") },
    d.proveNext[0] && { t: t("Add an example for {skill}", { skill: skillName(t, d.proveNext[0].skill) }), n: t("{jobs} {jobs, plural, one{job asks} other{jobs ask}} for this skill, and in your CV it’s only on a list.", { jobs: d.proveNext[0].jobs }), href: "/app/profile#facts", b: t("Add a fact") },
    questions[0] && { t: t("Answer the questions about your CV"), n: questions[0], href: "/app/profile#facts", b: t("Answer") },
  ].filter((s) => !!s);
  return (
    <div className="page">
      <Market title={fits ? t("{fits} {fits, plural, one{job fits} other{jobs fit}} you{partly}", { fits, partly: partly ? t(", {partly} more partly", { partly }) : "" }) : partly ? t("No exact match, {partly} {partly, plural, one{job fits} other{jobs fit}} partly", { partly }) : t("No job passes these conditions")}
        d={{ other: why.get("role")?.length ?? 0, abroad: why.get("country")?.length ?? 0, level, ifs, groups: [{ key: "fit", name: t("fit"), ids: [...fit] }, { key: "done", name: t("applied or hidden"), ids: done }, ...ORDER.filter((k) => k !== "role" && k !== "country").map((k) => ({ key: k, name: t(WHY[k]), ids: why.get(k) ?? [] }))] }} />

      <section className="part"><h2>{t("Plan for the week")}</h2><div className="lines">{plan.map((s) => <div key={s.t} className="line"><span><b>{s.t}</b><p className="muted">{s.n}</p></span><Link className="btn ghost sm" href={s.href}>{s.b}</Link></div>)}</div></section>

      {d.topGaps.length > 0 && (
        <section className="part"><h2>{t("What’s missing most often")}</h2><p className="muted">{t("Among the jobs that fit you. If you have any of these in your experience, add a fact, and the match will grow.")}</p>
          {d.topGaps.map((g) => <div key={g.skill} className="gap-row"><b>{skillName(t, g.skill)}</b><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(60, Math.ceil(g.jobs / Math.ceil(maxGap / 60))) }, (_, i) => <i key={i} />)}</span><span className="muted">{g.jobs} {t("{jobs, plural, one{job} other{jobs}}", { jobs: g.jobs })}</span></div>)}
        </section>
      )}

      {lv.byLevel.length > 1 && (
        <section className="part"><h2>{t("Your level on the market")}</h2>
          <p className="muted">{lv.stretch ? t("By years you already pass for {level}: they usually ask for {medianYears} there. Show the decisions that were yours in the CV.", { level: t(SENIORITY[lv.stretch.level]!), medianYears: lv.stretch.medianYears }) : lv.level && lv.years != null ? t("In the CV you read as {level}, {years} of experience.", { level: t(SENIORITY[lv.level]!), years: yearsText(t, lv.years) }) : t("How many jobs with your titles there are at each level.")}</p>
          <div className="levels">{lv.byLevel.map((l) => <div key={l.level} className={l.level === lv.level ? "me" : ""}><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(l.jobs, 90) }, (_, i) => <i key={i} />)}</span><b>{t(SENIORITY[l.level]!)}{l.level === lv.level && t(", that’s you")}</b><br /><span className="muted small">{l.jobs}{l.medianYears != null && t(", usually {medianYears}+ years", { medianYears: l.medianYears })}</span></div>)}</div>
        </section>
      )}

      {(d.salary || d.competition) && (
        <section className="part"><h2>{t("Money and the queue")}</h2><div className="lines">
          {d.salary && <div className="line"><span><b>{t(yearly ? msg("{p25} – {p75} a year") : msg("{p25} – {p75} a month"), { p25: pay(t, d.salary.p25, d.salary.currency, yearly), p75: pay(t, d.salary.p75, d.salary.currency, yearly) })}</b><p className="muted">{t("Half of the jobs that state a salary are within these limits. The middle is {median}, counted from {sample} {sample, plural, one{job} other{jobs}}.", { median: pay(t, d.salary.median, d.salary.currency, yearly), sample: d.salary.sample })}</p></span></div>}
          {d.competition && <div className="line"><span><b>{t("{x} {x, plural, one{application} other{applications}} for a typical job", { x: d.competition.medianApplications30d })}</b><p className="muted">{t("In 30 days, among the jobs that fit you. Mass mailing gets lost here, so fewer but more precise is better.")}</p></span></div>}
        </div></section>
      )}

      {questions.length > 0 && <section className="part"><h2>{t("What to make clear in the CV")}</h2><ul>{questions.map((q) => <li key={q}>{q}</li>)}</ul><Link href="/app/profile#facts">{t("Add the answers as facts")}</Link></section>}
      <p className="muted small" style={{ marginTop: 40 }}>{rich(t, "Jobs from the last 30 days, updated twice a day. We compared you with {jobs} open ones. <a>How we know</a>", { jobs: num(t, jobs.length), a: (c) => <Link href={t.to("/how")}>{c}</Link> })}</p>
      <p className="muted small">{t("The report is counted anew each time and is always free.")}</p>
    </div>
  );
}
