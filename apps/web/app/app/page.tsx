import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { STEPS, companyKey, followUp, skillName, skillSpans } from "@air/core";
import { type AppRow, friendsOf, journeyOf, linkToken, listApplications, loadProfile, sentThisWeek } from "@air/db";
import { Refresh } from "@/components/client";
import { llmMode } from "@air/core/src/llm/claude-cli";
import { Reading, Upload } from "@/components/cv";
import { FollowUp } from "@/components/follow-up";
import { MyField } from "@/components/pictures";
import { Prefs } from "@/components/prefs";
import { ReplyMark } from "@/components/reply";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { lastCv, prefLists, prefValues } from "@/lib/cv-view";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { jobHref } from "@/lib/href";
import { myPath } from "@/lib/path";
import { myAccess } from "@/lib/pay";
import { rankedFor } from "@/lib/ranked";
import { toRow } from "@/lib/rows";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, here } from "@/lib/i18n";
import { longDay } from "@/lib/ui";

const WEEK_GOAL = 5;
const waited = (a: AppRow) => Math.floor((Date.now() - (a.submittedAt ?? a.statusChangedAt).getTime()) / 86_400_000);
const STAGES: [string, string[]][] = [[msg("waiting for an answer"), ["submitted", "viewed"]], [msg("talking to a recruiter"), ["screen"]], [msg("at interviews"), ["interview", "final"]], [msg("offers"), ["offer"]]];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const t = await getT();
  const user = await requireUser();
  const { error } = await searchParams, flash = <Flash text={error && errorText(t, error)} bad />;
  const [last, p] = await Promise.all([lastCv(user.id), loadProfile(sql, user.id)]);
  const parsing = last?.status === "parsed" || last?.status === "processing";

  if (!p?.facts.some((f) => f.confirmed)) {
    if (p?.facts.length) redirect("/app/cv/check");
    if (parsing) {
      const spans = skillSpans(last.text), names = [...new Set(spans.map((s) => s.key))].map((k) => skillName(t, k));
      return (
        <div className="page">{flash}
          <div className="head"><div><h1>{t("While we’re reading, tell us what you’re looking for")}</h1></div></div>
          <div className="read"><Reading off={llmMode() === "none"} text={last.text} spans={spans} since={last.at.toISOString()} names={names} /><Prefs v={prefValues(p!, last.text, (await here()).country, t.tag.slice(0, 2))} lists={prefLists(t)} auto /></div>
        </div>
      );
    }
    return (
      <div className="page">{flash}
        <Upload title={last?.status === "failed" ? t("We couldn’t read this file") : last ? t("There’s too little about your experience in the CV") : t("Show us your CV, and we’ll show you your market")}>
          <p>{last?.status === "failed" ? t("We’ll look at it by hand. It’s quicker to try another file: a PDF from Word or Google Docs.") : last ? t("We didn’t find jobs or results to stand on. Add them and upload the CV again.") : t("We’ll write out your experience and skills, you’ll check them, and you’ll see the jobs where you have a chance and the light is on. ")}</p>
        </Upload>
        <div className="after">
          <div><h2>{t("Who sees my CV")}</h2><p>{t("You, Anthropic’s Claude model, which reads it, and the owner of the service if something goes wrong. Employers don’t: only you send it.")}</p></div>
          <div><h2>{t("What happens next")}</h2><p>{t("We’ll write out the facts, and you’ll confirm the true ones. One button in the settings deletes everything.")}</p></div>
          <div><h2>{t("No CV at hand?")}</h2><p>{t("Save your LinkedIn profile as PDF or just paste the text, that’s enough to start.")}</p></div>
        </div>
      </div>
    );
  }

  const [j, { items, decisions }, apps, sent, [tg], access, friends] = await Promise.all([journeyOf(sql, user.id), rankedFor(p), listApplications(sql, user.id), sentThisWeek(sql, user.id), sql`select telegram_chat_id from profiles where user_id = ${user.id}`, myAccess(user.id), friendsOf(sql, user.id)]);
  const way = j?.status === "active" ? (await myPath(p)).view : null, step = way?.week && STEPS[way.week.step];
  const done = new Set(apps.map((a) => a.jobId));
  const rows = items.filter((x) => decisions.get(x.job.id)?.decision !== "skip" && !done.has(x.job.id)).map((x) => toRow(t, x, decisions.get(x.job.id)?.decision));
  const start = rows.filter((r) => r.tier === "start"), fits = rows.filter((r) => r.tier !== "maybe").length, partly = rows.length - fits, saved = rows.filter((r) => r.decision), fresh = rows.filter((r) => r.age < 1).length;
  const due = apps.filter((a) => ["submitted", "viewed"].includes(a.status) && a.remindAt && a.remindAt <= new Date()), talks = apps.filter((a) => ["screen", "interview", "final"].includes(a.status));
  const look = rows.filter((r) => !r.decision), best = (start.some((r) => !r.decision) ? look.filter((r) => r.tier === "start") : look).slice(0, 3), now = Math.min(5, start.filter((r) => !r.decision).length);
  const insiders = friends.filter((f) => f.status === "new").map((f) => ({ f, r: rows.find((r) => r.tier !== "maybe" && companyKey(r.company) === companyKey(f.company)) })).filter((x) => x.r);
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  const sum = fits ? t("{fits} {fits, plural, one{job fits} other{jobs fit}} you{partly}", { fits, partly: partly ? t(", {partly} more partly", { partly }) : "" }) : t("{partly} {partly, plural, one{job fits} other{jobs fit}} you partly", { partly });
  const wanted = (await cookies()).get("air_job")?.value, asked = wanted && !done.has(wanted) && !decisions.has(wanted) ? (await sql`select id, title from jobs where id = ${wanted} and closed_at is null`)[0] : undefined;
  const title = now ? t("{now} {now, plural, one{job is} other{jobs are}} worth a look today", { now }) : rows.length ? (fits ? sum : t("There’s no exact match right now, only partial ones")) : t("No new jobs for you yet");
  return (
    <div className="page">{flash}
      {parsing && <><Refresh /><p className="notice" role="status">{t("We’re reading the new CV. For now these are jobs for the previous one.")}</p></>}
      {last?.status === "failed" && <p className="notice">{rich(t, "We couldn’t read the new CV, so we’re using the previous one. <a>Upload another file</a>", { a: (c) => <Link href="/app/cv">{c}</Link> })}</p>}
      {asked && <p className="notice between"><span>{rich(t, "Before signing up you were interested in <b>{string}</b>", { b: (c) => <b>{c}</b>, string: asked.title as string })}</span><Link className="btn sm" href={jobHref(asked.id as string)}>{t("Do I fit?##mine")}</Link></p>}
      <section className="mine">
        <h1>{title}</h1>
        {rows.length > 0 ? <>
          <p className="mine-sub">{now ? t("You fit, and the light is on. ") : fits ? t("Where you fit, the light is dimmer or the queue is long. Start with the best ones. ") : t("The quickest way to see more is another job title or way of working in your profile. ")}</p>
          <div className="best">{best.map((r) => (
            <Link key={r.id} href={jobHref(r.id)}><ReplyMark level={r.level} by={r.by} /><span><b>{r.title}</b><span>{r.company}, {r.where}</span><span className="muted">{r.line}. {r.fit}</span></span>{r.pay && <span className="pay">{r.pay}</span>}</Link>
          ))}</div>
          {best[0] && <Link className="btn big only-small" href={jobHref(best[0].id)}>{t("Start looking")}</Link>}
          <MyField rows={rows} />
          <p className="between mine-foot"><span>{now || !fits ? `${sum}. ` : ""}{fresh > 0 && t("{fresh} {fresh, plural, one{has} other{have}} appeared in the last 24 hours.", { fresh })}</span><Link href="/app/jobs">{t("See all {rows}", { rows: rows.length })}</Link></p>
        </> : <p className="mine-sub">{rich(t, "The list is updated twice a day. The quickest way to make it longer is another job title or way of working <a>in your profile</a>.", { a: (c) => <Link href="/app/profile">{c}</Link> })}</p>}
      </section>

      {(insiders.length > 0 || talks.length > 0 || due.length > 0 || saved.length > 0) && (
        <section className="part">
          <h2>{t("Waiting for you")}</h2>
          {talks.slice(0, 2).map((a) => (
            <div key={a.id} className="todo"><div><h3>{t("Get ready to talk to {company}", { company: a.company })}</h3><p className="muted">{t("{title}. What to tell them and what they may ask.", { title: a.title })}</p></div><Link className="btn sm" href={`${jobHref(a.jobId)}#interview`}>{t("Get ready")}</Link></div>
          ))}
          {insiders.slice(0, 2).map(({ f, r }) => (
            <div key={f.id} className="todo"><div><h3>{t("Write to {name} at {company}", { name: f.name, company: f.company })}</h3><p className="muted">{t("There is a job for you there: {title}. The words are ready.", { title: r!.title })}</p></div><Link className="btn sm" href={`${jobHref(r!.id)}#inside`}>{t("Show the text")}</Link></div>
          ))}
          {due.slice(0, 3).map((a) => <FollowUp key={a.id} id={a.id} url={a.url} title={t("Follow up with {company}", { company: a.company })} note={t("{title}, {a} {a, plural, one{day} other{days}} without an answer", { title: a.title, a: waited(a) })} text={followUp(t, { title: a.title, days: waited(a) })} />)}
          {saved.slice(0, 3).map((r) => (
            <div key={r.id} className="todo"><div><h3>{t("Saved: {title}, {company}", { title: r.title, company: r.company })}</h3><p className="muted">{r.line}. {r.fit}</p></div><Link className="btn ghost sm" href={`${jobHref(r.id)}#draft`}>{t("To the letter")}</Link></div>
          ))}
        </section>
      )}

      {(!j || j.status === "talk") && <section className="part line" style={{ borderTop: "1px solid var(--line)" }}><span><b>{t("From needing a job to the first day at it")}</b><p className="muted">{j ? t("The answers are saved. What’s left is to choose a direction, and we’ll draw up the plan and the date.") : t("Six questions, and we’ll draw up a plan: the direction, a goal for every week and a date.")}</p></span><Link className="btn sm" href="/app/path">{j ? t("Choose a direction") : t("Make my plan")}</Link></section>}

      <section className="part">
        <h2>{t("This week")}</h2>
        {way?.week && !way.j.pausedAt ? <>
          <div className="week"><span className="goal" aria-hidden="true">{Array.from({ length: way.week.target }, (_, i) => <i key={i} className={i < way.week!.sent ? "on" : ""} />)}</span><span><b>{t("{sent} of {WEEK_GOAL} applications.", { sent: way.week.sent, WEEK_GOAL: way.week.target })}</b> <span className="muted">{way.j.guaranteed ? t("A job by {due}.", { due: longDay(t, way.j.dueAt!) }) : t("The plan runs until {due}.", { due: longDay(t, way.j.dueAt!) })}</span></span></div>
          {step && <div className="todo"><div><h3>{t(step.title)}</h3><p className="muted">{way.week.stepAt ? t("The step of this week is done.") : t(step.why)}</p></div><Link className={`btn sm ${way.week.stepAt ? "ghost" : ""}`} href="/app/path">{way.week.stepAt ? t("My plan") : t("How to do it")}</Link></div>}
        </> : <div className="week"><span className="goal" aria-hidden="true">{Array.from({ length: WEEK_GOAL }, (_, i) => <i key={i} className={i < sent ? "on" : ""} />)}</span><span><b>{t("{sent} of {WEEK_GOAL} applications.", { sent, WEEK_GOAL })}</b> <span className="muted">{sent >= WEEK_GOAL ? t("The goal for the week is reached.") : t("Five precise ones give more than fifty identical ones.")}</span></span></div>}
        {apps.length > 0 && <div className="stages">{STAGES.map(([name, st]) => { const n = apps.filter((a) => st.includes(a.status)).length; return (
          <Link key={name} href="/app/applications"><b>{n}</b><br /><span className="small">{t(name)}</span><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(n, 40) }, (_, i) => <i key={i} />)}</span></Link>
        ); })}</div>}
      </section>
      {!tg?.telegram_chat_id && bot && secret && (
        <section className="part line" style={{ borderTop: "1px solid var(--line)" }}><span><b>{t("New jobs in Telegram")}</b><p className="muted">{access.plan === "free" ? t("Up to five of the best every Monday. With a subscription, every morning at 9:00, plus reminders about applications.") : t("Every morning at 9:00 your time, only the ones that fit you, plus reminders about applications.")}</p></span><a className="btn ghost sm" href={`https://t.me/${bot}?start=${linkToken(user.id, secret)}`} target="_blank" rel="noopener noreferrer">{t("Connect")}</a></section>
      )}
    </div>
  );
}
