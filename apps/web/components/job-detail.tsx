import Link from "next/link";
import { notFound } from "next/navigation";
import { type ProofProfile, GOOD_FIT, advice, askText, blockText, companyKey, fitLine, ghostScore, interviewPrep, isFeed, lightBy, match, replyLevel, replyLine, signalText, skillName, tier } from "@air/core";
import { decisionMap, friendsOf, loadDraft, ourReplies, rowToJob } from "@air/db";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { myAccess, payInfo } from "@/lib/pay";
import { lookUp } from "@/lib/href";
import { conditions } from "@/lib/rows";
import { APP_STATUS, SOURCE, WORKPLACE, ago, day, salary } from "@/lib/ui";
import { AddFriend, Asking } from "./friends";
import { Icon } from "./icons";
import { Fold, JobRoom, Letter, TopBar } from "./job-room";
import { ReplyMark } from "./reply";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

const dot = (s: string) => s.replace(/\.?$/, ".");

/** One vacancy, answered in the order a person asks: is it worth it, do I fit, what do I send. */
export async function JobDetail({ id, p, userId, preview, auto = false }: { id: string; p: ProofProfile; userId: string; /** Shown next to the list before anything is chosen. */ preview?: boolean; auto?: boolean }) {
  const t = await getT();
  const [row] = await sql`select * from jobs where id = ${id}`;
  if (!row) notFound();
  const job = rowToJob(row as never), mine = confirmedOnly(p);
  const m = match(mine, job), g = ghostScore(job, { now: new Date() }), level = replyLevel(job), n = job.signals?.applications30d;
  const [draft, [app], decisions, a, friends, ours] = await Promise.all([loadDraft(sql, userId, id), sql<{ status: string; submitted_at: Date | null }[]>`select status, submitted_at from applications where user_id = ${userId} and job_id = ${id}`, decisionMap(sql, userId), myAccess(userId), friendsOf(sql, userId), ourReplies(sql, job.company)]);
  const inside = friends.filter((f) => companyKey(f.company) === companyKey(job.company)), over = app && ["offer", "rejected", "withdrawn"].includes(app.status);
  const counted = a.plan === "free", info = counted ? await payInfo(userId) : null;
  const talking = app && ["viewed", "screen", "interview", "final"].includes(app.status);
  const fact = new Map(mine.facts.map((f) => [f.id, f.text])), skill = new Map(mine.skills.map((s) => [s.key, s]));
  // Skills proven by the same sentence stand together, so it is read once.
  const proven = new Map<string, string[]>();
  for (const k of m.matched) { const why = skill.get(k)?.proof.map((x) => fact.get(x)).find(Boolean) ?? ""; proven.set(why, [...(proven.get(why) ?? []), skillName(t, k)]); }
  const conds = conditions(t, job, m, { years: p.yearsExperience, english: p.englishLevel, seniority: p.seniority });
  const pay = salary(t, job), fits = m.eligible && m.score >= GOOD_FIT, prep = talking ? interviewPrep(t, mine, job) : null;
  const total = m.matched.length + m.missing.length, met = m.matched.length, badConds = conds.filter((c) => c.ok === false), okConds = conds.filter((c) => c.ok !== false);
  const go = m.eligible && g.band !== "high" && tier(job, m) === "start";
  const answered = job.signals?.lastRespondedAt ? t("The recruiter last replied {x}", { x: ago(t, job.signals.lastRespondedAt) }) : "";
  const pitch = [m.read && total ? (m.missing.length ? t("You have {met} of the {total} skills they ask for", { met, total }) : fitLine(t, m, (k) => skillName(t, k))) : "", replyLine(t, job), answered].filter(Boolean);
  const good = met + okConds.length;
  // How often they answer is said above already, and a posting pushed up again tells its age itself.
  const pushed = g.signals.some((s) => s.code === "bumped"), odd = g.signals.filter((s) => !["slow_responses", "fast_responses", "silent"].includes(s.code) && !(pushed && s.code.startsWith("age_")));
  return (
    <JobRoom key={id} id={id} url={job.applyUrl ?? job.url} source={SOURCE[job.source] ?? t("company’s site")} decision={decisions.get(id)?.decision} sent={app?.status ?? null} closed={!!row.closed_at} auto={auto}
      plan={{ counted, left: a.freeLeft, info, pitch, weak: !fits || g.band === "high" || level === 1 }}
      letter={draft ? { edited: draft.edited, template: draft.source === "template", dropped: draft.dropped.filter((d) => d.where === "message").map((d) => d.text), cvLines: draft.cvLines.map((l) => l.text),
        lines: draft.message.map((l) => ({ text: l.text, facts: l.factIds.map((f) => fact.get(f)).filter((x): x is string => !!x) })) } : null}>
      <TopBar />
      {row.closed_at && <p className="notice">{t("This job was closed {closed_at}.", { closed_at: day(t, row.closed_at) })}</p>}
      {preview ? <h2 className="vh1">{job.title}</h2> : <h1 className="vh1">{job.title}</h1>}
      <p className="job-sub">{job.company}, {t(WORKPLACE[job.workplace]!).toLowerCase()}{job.locations.length > 0 && `, ${job.locations.slice(0, 3).join(", ")}`}{pay && <>. <b className="nowrap">{pay}</b></>}</p>

      <section className={`verdict-big ${go ? "go" : fits ? "" : "calm"}`}>
        <span className="row"><ReplyMark level={level} by={lightBy(job)} label={false} /><b>{replyLine(t, job)}</b></span>
        <h2>{advice(t, job, m, g)}</h2>
        {!m.eligible && <p>{m.blockers.map((b) => blockText(t, b)).join(". ")}.</p>}
        {n != null && <div className="queue only-wide" aria-hidden="true">{Array.from({ length: Math.min(n, 120) }, (_, i) => <i key={i} />)}{n > 120 && <span className="small">{t("and {n} more", { n: n - 120 })}</span>}<i className="you" /></div>}
        <p className="small">{answered && `${answered}. `}{g.band !== "low" && odd.map((s) => dot(signalText(t, s))).join(" ")}</p>
      </section>
      <p className="muted small src">{rich(t, "Data from {source}, checked {last_seen_at}. <a>How we know</a>", { source: isFeed(job.source) ? /* These sites ask for a plain link, without nofollow or a hidden referrer. */ <a href={job.url} target="_blank" rel="noopener">{SOURCE[job.source]}</a> : SOURCE[job.source] ?? t("the company’s site"), last_seen_at: ago(t, row.last_seen_at), a: (c) => <Link href={t.to("/how")}>{c}</Link> })}</p>

      {ours && <p className="muted small src">{t("{answered} of {people} people who applied to this company through us got an answer.", { answered: ours.answered, people: ours.people })}</p>}

      {!row.closed_at && !over && (inside.length > 0 || fits) && (
        <section className="part" id="inside">
          <h2>{inside.length ? t("{name} works there", { name: inside[0]!.name }) : t("Do you know anyone there?")}</h2>
          <p className="muted">{inside.length ? t("Write to them before you apply: a word from inside goes round the queue.") : t("People who come with a recommendation get to an interview far more often than those who only apply.")}</p>
          {inside.map((f) => <Asking key={f.id} id={f.id} name={f.name} note="" status={f.status} jobId={id} text={askText(t, { name: f.name, from: f.from, company: job.company, job: { title: job.title, url: job.url } })} />)}
          <div className="row" style={{ marginTop: 12 }}><AddFriend company={job.company} more={inside.length > 0} /><a className="btn quiet sm" href={lookUp(job.company)} target="_blank" rel="noopener noreferrer">{t("Look on LinkedIn")}</a></div>
        </section>
      )}

      {prep && (
        <section className="part" id="interview">
          <h2>{t("Getting ready for the interview")}</h2>
          <p className="muted">{t("Put together from what the job asks for and your confirmed facts.")}</p>
          <div className="lines">
            {prep.strong.map((s) => <div key={s.skill} className="line"><span><b>{t("Tell them about {skill}", { skill: s.skill })}</b><p>{s.facts.map(dot).join(" ")}</p></span></div>)}
            {prep.stories.map((s) => <div key={s} className="line"><span><b>{t("A result with a number")}</b><p>{s}</p></span></div>)}
            {prep.prepare.length > 0 && <div className="line"><span><b>{t("Think of an example")}</b><p>{t("These skills are in your CV, but without an example: {prepare}.", { prepare: prep.prepare.join(", ") })}</p></span></div>}
            {prep.gaps.length > 0 && <div className="line"><span><b>{t("They may ask about {gaps}", { gaps: prep.gaps.join(", ") })}</b><p>{t("This isn’t in your CV. Say so honestly and name the closest thing you know.")}</p></span></div>}
            <div className="line"><span><b>{t("Ask them")}</b><p>{prep.ask.join(" ")}</p></span></div>
          </div>
        </section>
      )}

      <section className="part">
        <h2>{!m.read ? t("What they ask for") : m.missing.length ? t("You have {met} of {total} skills", { met, total }) : fitLine(t, m, (k) => skillName(t, k))}</h2>
        {!m.read && <p className="muted">{t("We couldn’t pick out the skills from this description, so we look at the title, level and experience. Read the requirements below.")}</p>}
        <ul className="asks">
          {m.missing.map((k) => <li key={k} className="no"><Icon name="close" size={18} /><span><b>{skillName(t, k)}</b><span className="muted">{t("they ask for it, and it isn’t in the CV")}</span></span></li>)}
          {badConds.map((c) => <li key={c.name} className="no"><Icon name="close" size={18} /><span><b>{c.name}: {c.asks}</b><span className="muted">{c.named ? t("you have {has}", { has: c.has }) : c.has}</span></span></li>)}
        </ul>
        {m.missing.length > 0 && <p className="muted small" style={{ marginTop: 8 }}>{rich(t, "Do you have it? <a>Add a fact</a>, and it will get into the letter.", { a: (c) => <Link href="/app/profile#facts">{c}</Link> })}</p>}
        {good > 0 && <Fold label={t("It matches: {good}", { good })}>
          <ul className="asks">
            {[...proven].map(([why, names]) => <li key={why || "-"}><Icon name="check" size={18} /><span><b>{names.join(", ")}</b><span className="muted">{why || <>{rich(t, "among your skills, but no example. <a>Add one</a>", { a: (c) => <Link href="/app/profile#facts">{c}</Link> })}</>}</span></span></li>)}
            {okConds.map((c) => <li key={c.name} className={c.ok ? "" : "dunno"}>{c.ok ? <Icon name="check" size={18} /> : <span className="q" aria-hidden="true">?</span>}<span><b>{c.name}: {c.asks}</b><span className="muted">{c.named ? t("you have {has}", { has: c.has }) : c.has}</span></span></li>)}
          </ul>
        </Fold>}
      </section>

      <section className="part" id="draft">
        <h2>{t("Letter")}</h2>
        {app && <p className="notice ok" role="status">{rich(t, "Sent {submitted_at}, status: {toLowerCase}. <a>To applications</a>", { submitted_at: day(t, app.submitted_at), toLowerCase: t(APP_STATUS[app.status] ?? app.status).toLowerCase(), a: (c) => <Link href="/app/applications">{c}</Link> })}</p>}
        <Letter />
      </section>

      <section className="part">
        <h2>{t("Job description")}</h2>
        <details><summary>{t("Read it here")}</summary><p className="descr">{job.description}</p></details>
      </section>
    </JobRoom>
  );
}
