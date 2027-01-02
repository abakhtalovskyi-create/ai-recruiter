import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { type Direction, type Market, type ProofProfile, ROLE_CHOICES, STAGES, STAGE_NAMES, STEPS, marketOf, money, needAdvice, skillName, stageOf } from "@air/core";
import { type Journey, type View, covered, journeyOf, loadProfile, refundRequests, whyNoPromise } from "@air/db";
import { Again, Studying } from "@/components/analysis";
import { Claim, Found, Keep, Pause, StepDone, StillLooking, TakePromise, Talk, TalkAgain, Turn } from "@/components/path";
import { msg } from "@air/core/src/i18n/t";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getT, here } from "@/lib/i18n";
import { currentJobs } from "@/lib/jobs";
import { around, myAnalysis, myPath, ownMarket, weeksFor } from "@/lib/path";
import { rich } from "@/lib/rich";
import type { W } from "@/lib/t";
import { day, longDay, num } from "@/lib/ui";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("My way##nav") });
const sumOf = (t: W, xs: { amount: number; currency: string }[]) => { const by = new Map<string, number>(); for (const x of xs) by.set(x.currency, (by.get(x.currency) ?? 0) + x.amount); return [...by].map(([c, n]) => money(n, c, t.tag)).join(" + "); };

export default async function Path({ searchParams }: { searchParams: Promise<{ around?: string }> }) {
  const t = await getT(), user = await requireUser(), [{ around: look }, j, p, { country }] = await Promise.all([searchParams, journeyOf(sql, user.id), loadProfile(sql, user.id), here()]);
  const ready = !!p?.facts.some((f) => f.confirmed);

  if (!j) return (
    <div className="page slim"><div className="head"><div><h1>{t("What brings you to the search?")}</h1><p className="muted">{t("A good recruiter asks this before looking at the CV. The plan, the direction and the date depend on your answers.")}</p></div></div><Talk /></div>
  );
  if (j.status === "found") return <Start t={t} j={j} />;
  if (j.status === "claimed") {
    const asked = (await refundRequests(sql, { userId: user.id })).filter((r) => r.reason === "guarantee"), open = asked.filter((r) => !r.doneAt);
    return <div className="page slim"><div className="head"><div><h1>{open.length ? t("We’re returning {sum}", { sum: sumOf(t, open) }) : t("The money is returned")}</h1><p className="muted">{open.length ? t("The request was received on {at}. We’ll send the money within three working days. The renewal is off.", { at: day(t, open[0]!.at) }) : t("You did your part, and we didn’t manage ours in time.")}</p></div></div>
      <section className="part"><h2>{t("The search goes on")}</h2><p className="muted">{t("The free part stays with you: all the jobs, the report and the tracker. Answer the questions again, and we’ll draw up a new plan from what we have learned.")}</p><Talk v={j.need} /></section></div>;
  }
  if (!p || !ready) return (
    <div className="page slim"><Way t={t} at="cv" /><div className="head"><div><h1>{t("Now show us what you can do")}</h1><p className="muted">{t("We know why you need a job. To choose a direction and name a date, we need your CV: we compare your skills with every open job.")}</p></div></div>
      <Link className="btn" href="/app">{p?.facts.length ? t("Check the facts from the CV") : t("Add the CV")}</Link><section className="part"><h2>{t("Your answers")}</h2><TalkAgain v={j.need} /></section></div>
  );
  if (!(await currentJobs()).length) return <div className="page"><div className="blank"><h2>{t("Still collecting jobs")}</h2><p>{t("There’s nothing to compare with yet. Look in again in a few hours.")}</p></div></div>;

  const own = await ownMarket(p), market = marketOf(own.jobs), canWiden = p.workplaces.length > 0 && p.workplaces.length < 3;
  const read = await myAnalysis(p, j.need), personal = read?.done?.analysis;
  if (j.status === "talk") {
    const weeks = weeksFor(p, p.targetRoles[0] ?? "", country), tips = needAdvice(t, j.need, { market, weeks, canWiden }), show = j.need.open !== "stay" || market !== "enough" || j.need.why === "fading";
    return (
      <div className="page"><Way t={t} at="direction" />
        <section className="mine"><h1>{market === "enough" ? t("There are enough jobs in your direction") : market === "narrow" ? t("Your direction is narrow right now") : t("There are almost no jobs in your direction")}</h1>
          <p className="mine-sub">{rich(t, "{role}: in 30 days we’ve found <b>{jobs}</b> {jobs, plural, one{live job} other{live jobs}} open to you by country, format, language and level. Five applications a week need at least 20.", { b: (c) => <b>{c}</b>, role: p.targetRoles.join(", "), jobs: own.jobs })}</p>
          <p>{t("Your plan here would be {weeks} weeks long, until {date}. That’s about twice as long as a usual search, so there’s room for bad weeks.", { weeks, date: longDay(t, new Date(Date.now() + weeks * 604_800_000)) })}</p>
          <Keep>{t("Stay with it and begin")}</Keep></section>
        {read && <Read t={t} r={read} p={p} going={false} />}
        {!personal && tips.length > 0 && <section className="part"><h2>{t("What follows from your answers")}</h2><ul className="tips">{tips.map((x) => <li key={x}>{x}</li>)}</ul></section>}
        {show && <Around p={p} going={false} />}
        <section className="part"><h2>{t("Your answers")}</h2><TalkAgain v={j.need} /></section>
      </div>
    );
  }

  const { view: v, left, apps } = await myPath(p);
  if (!v) return null;
  const talks = apps.filter((a) => ["screen", "interview", "final"].includes(a.status)).length, offers = apps.filter((a) => a.status === "offer").length;
  const at = stageOf({ need: true, started: true, cv: true, sent: apps.length, talks, offers, found: false }), w = v.week, step = w && STEPS[w.step], mine = w && personal?.steps.find((s) => s.step === w.step)?.how;
  const no = j.guaranteed ? "already" : await whyNoPromise(sql, user.id, { country, jobs: own.jobs }), owed = j.guaranteed ? sumOf(t, await covered(sql, v.j)) : "";
  const due = longDay(t, v.j.dueAt!), won = v.j.guaranteed && v.over && v.score.counted >= v.score.needed;
  return (
    <div className="page"><Way t={t} at={at} />
      <section className="mine path">
        <h1>{v.over ? t("The date has come") : v.j.guaranteed ? t("A job by {due}", { due }) : t("Your plan runs until {due}", { due })}</h1>
        <p className="mine-sub">{v.over ? (won ? t("There’s no job, and you kept your part. Now it’s our turn.") : v.j.guaranteed ? t("{counted} weeks are counted out of the {needed} needed, so the money isn’t returned. Let’s see what to change, and go on.", { counted: v.score.counted, needed: v.score.needed }) : t("Let’s look at what didn’t work and draw up a new plan.")) : v.j.guaranteed ? t("If there’s no job by then and the weeks are counted, we return everything you paid.") : t("This is a plan, not a promise. Every week you keep lights one window.")}</p>
        <Weeks t={t} v={v} />
        {won && <div style={{ marginTop: 20, maxWidth: 420 }}><Claim sum={owed} /></div>}
        {v.over && !won && <div style={{ marginTop: 20 }}><Keep>{t("Begin a new plan")}</Keep></div>}
      </section>

      {v.j.pausedAt && <p className="notice between" style={{ marginTop: 20 }}><span>{t("You’re on pause since {at}. The weeks don’t run and the date moves.", { at: day(t, v.j.pausedAt) })}</span><Pause on left={0} /></p>}
      {w && step && !v.j.pausedAt && (
        <section className="part"><h2>{t("This week, until {ends}", { ends: day(t, w.endsAt) })}</h2>
          <div className="todo"><div><h3>{w.target ? t("{sent} of {target} applications", { sent: w.sent, target: w.target }) : t("No applications needed this week")}</h3>
            <p className="muted">{w.sent >= w.target ? t("The goal for the week is reached.") : w.target < 5 ? t("There are fewer suitable jobs than usual, so the goal is smaller too.") : t("{left, plural, one{# job is} other{# jobs are}} open to you. Start from the top of the list: those fit best.", { left })}</p>
            <span className="goal" aria-hidden="true">{Array.from({ length: w.target }, (_, i) => <i key={i} className={i < w.sent ? "on" : ""} />)}</span></div><Link className={`btn sm ${w.sent >= w.target ? "ghost" : ""}`} href="/app/jobs">{t("To the jobs")}</Link></div>
          <div className="todo"><div><h3>{t(step.title)}</h3><p className="muted">{t(step.why)}</p><p>{mine ?? t(step.how)}</p></div>{"href" in step && !w.stepAt && <Link className="btn ghost sm" href={step.href!}>{t("Open")}</Link>}<div className="say"><StepDone key={w.n} n={w.n} ask={t(step.ask)} note={w.note} /></div></div>
          {w.counts ? <p className="notice ok" style={{ marginTop: 16 }}>{t("This week is counted. The window is lit.")}</p> : v.j.guaranteed && !w.paid && <p className="notice" style={{ marginTop: 16 }}>{rich(t, "This week won’t count without a subscription. <a>Renew it</a>", { a: (c) => <Link href="/app/billing">{c}</Link> })}</p>}
        </section>
      )}

      {read && <Read t={t} r={read} p={p} going />}

      {v.j.guaranteed && !v.over ? <Promise_ t={t} v={v} owed={owed} /> : !v.over && (!no || ["no_access", "market", "full"].includes(no)) ? <Offer t={t} no={no} jobs={own.jobs} /> : null}

      <section className="part"><h2>{t("Direction: {role}", { role: v.j.role })}</h2><p className="muted">{t("{jobs, plural, one{# live job} other{# live jobs}} in 30 days. {verdict}", { jobs: own.jobs, verdict: t(VERDICT[market]) })}{own.queue != null && ` ${t("A typical one gets {queue} applications.", { queue: num(t, own.queue) })}`}</p>
        {!look && market === "enough" && <Link className="btn ghost sm" href="/app/path?around=1#around" scroll={false}>{t("Where else my skills are needed")}</Link>}</section>
      {(look || market !== "enough") && <Around p={p} going />}

      <section className="part"><h2>{t("The plan and you")}</h2><div className="lines">
        <div className="line"><span><b>{t("You have an offer?")}</b><p className="muted">{t("That’s what it was all for.")}</p></span><Found never={j.need.never || undefined} /></div>
        {!v.over && !v.j.pausedAt && 28 - v.j.pausedDays >= 1 && <div className="line"><span><b>{t("Need a break?")}</b><p className="muted">{t("Illness, a trip, a hard month. Up to four weeks in all, and the date moves with them.")}</p></span><Pause on={false} left={Math.floor(28 - v.j.pausedDays)} /></div>}
        <div className="line"><span><b>{t("Has something changed?")}</b><p className="muted">{t("New answers change the advice, but not the date.")}</p></span></div></div>
        <div style={{ marginTop: 14 }}><TalkAgain v={j.need} /></div>
      </section>
    </div>
  );
}

const VERDICT: Record<Market, string> = { enough: msg("Enough for five good applications a week."), narrow: msg("Fewer than five a week, so a neighbouring title will help."), empty: msg("Almost nothing: it’s time to widen the search or move.") };

/** Seven stages in one line: where the person is, and what is still ahead. */
function Way({ t, at }: { t: W; at: (typeof STAGES)[number] }) {
  const n = STAGES.indexOf(at);
  return <ol className="way" aria-label={t("The way to a job")}>{STAGES.map((s, i) => <li key={s} className={i < n ? "past" : ""} aria-current={i === n ? "step" : undefined}><i aria-hidden="true" /><span>{t(STAGE_NAMES[s])}</span></li>)}</ol>;
}

/** Each week is a window: lit when it is counted. */
function Weeks({ t, v }: { t: W; v: View }) {
  const { counted, needed, spare } = v.score;
  return <>
    <div className="weeks" aria-hidden="true">{Array.from({ length: v.j.termWeeks }, (_, i) => { const w = v.weeks[i]; return <i key={i} className={w?.counts ? "on" : w && w === v.week ? "now" : w ? "off" : ""} />; })}</div>
    <p className="muted">{v.j.guaranteed ? t("{counted} of {needed} needed weeks are counted. {spare, plural, =0{No more weeks can be missed.} one{One more week can be missed.} other{# more weeks can be missed.}}", { counted, needed, spare }) : t("{counted} of {term} weeks are lit.", { counted, term: v.j.termWeeks })}</p></>;
}

function Promise_({ t, v, owed }: { t: W; v: View; owed: string }) {
  const s = v.score;
  return (
    <section className="part"><h2>{t("Money-back guarantee")}</h2>
      <p>{s.kept ? t("No job by {due}: one button here returns {owed}.", { due: longDay(t, v.j.dueAt!), owed: owed || t("everything you paid") }) : t("More weeks are missed than the rules allow, so there’ll be no refund at the end. The plan and our help stay. If you need it, take a pause before a week is lost, not after.")}</p>
      <details><summary>{t("Which weeks are counted")}</summary><div className="table"><table><thead><tr><th>{t("Week")}</th><th>{t("Applications")}</th><th>{t("Step")}</th><th>{t("Counted")}</th></tr></thead>
        <tbody>{[...v.weeks].reverse().map((w) => <tr key={w.n}><td className="nowrap">{day(t, w.startsAt)}</td><td>{t("{sent} of {target}", { sent: w.sent, target: w.target })}</td><td>{w.stepAt ? t("done##step") : t("no##step")}</td><td>{w.counts ? t("yes") : w === v.week ? t("still going") : !w.paid ? t("no, there was no subscription") : t("no##step")}</td></tr>)}</tbody></table></div></details>
      <p><Link href={t.to("/guarantee")} target="_blank">{t("All the rules")}</Link></p>
    </section>
  );
}
function Offer({ t, no, jobs }: { t: W; no: string | null; jobs: number }) {
  return (
    <section className="part"><h2>{t("A job by the date, or your money back")}</h2>
      {no === "market" ? <p>{t("In your direction there are {jobs, plural, one{# suitable job} other{# suitable jobs}} in 30 days, and we need 20 to promise a job honestly. Widen the search or add a direction, and the guarantee will open.", { jobs })}</p>
        : no === "full" ? <p>{t("We’ve begun with a small group, and all the places are taken. The plan works the same way without the guarantee.")}</p>
          : <><p>{t("Keep four weeks out of five: the applications and the step. If there’s no job by the date, we return every payment made for the plan. The count begins on the day you agree.")}</p>
            {no === "no_access" ? <p>{rich(t, "It comes with a subscription. <a>Choose one</a>, <b>read the rules</b>", { a: (c) => <Link href="/app/billing">{c}</Link>, b: (c) => <Link href={t.to("/guarantee")} target="_blank">{c}</Link> })}</p> : <TakePromise rules={t.to("/guarantee")} />}</>}
    </section>
  );
}

/** What Claude saw in this very person, with the evidence. On the way it is folded: the week comes first. */
function Read({ t, r, p, going }: { t: W; r: NonNullable<Awaited<ReturnType<typeof myAnalysis>>>; p: ProofProfile; going: boolean }) {
  const a = r.done?.analysis, d = a?.direction;
  if (!a) return <section className="part"><h2>{t("What gets in your way")}</h2>{r.open ? <Studying /> : <p className="muted">{t("We couldn’t make a personal read this time. The plan is counted from your answers and live jobs.")}</p>}{!r.open && r.mayAsk === "yes" && <Again>{t("Try again")}</Again>}</section>;
  const more = (
    <>
      {d && <><h3>{d.choice === "stay" ? t("Stay in your direction") : d.choice === "add" ? t("Add a direction: {role}", { role: d.role }) : t("Change direction: {role}", { role: d.role })}</h3><p>{d.why}</p>{d.role && !p.targetRoles.includes(d.role) && <Turn role={d.role} going={going} />}</>}
      {a.strengths.length > 0 && <><h3>{t("What to lean on")}</h3><ul className="tips">{a.strengths.map((s) => <li key={s.text}>{s.text}</li>)}</ul></>}
      {a.headline && <><h3>{t("A headline for your CV")}</h3><p className="speech">{a.headline}</p></>}
      {a.questions.length > 0 && <><h3>{t("What we’d like to know")}</h3><ul className="tips">{a.questions.map((q) => <li key={q}>{q}</li>)}</ul><Link className="btn ghost sm" href="/app/profile#facts">{t("Add it to the facts")}</Link></>}
    </>
  );
  return (
    <section className="part read-me"><h2>{t("What gets in your way")}</h2>
      {a.summary.length > 0 && <p>{a.summary.join(" ")}</p>}
      {a.blockers.map((b) => <div key={b.title} className="todo"><div><h3>{b.title}</h3><p className="muted">{b.why}</p><p>{b.fix}</p></div></div>)}
      {going ? <details><summary>{t("Direction, strengths and questions")}</summary>{more}</details> : more}
      {r.open ? <Studying /> : <div className="between" style={{ marginTop: 18 }}><p className="muted small">{t("Claude read this on {at} from your confirmed facts, answers and live jobs. It can be wrong: check it against what you know.", { at: day(t, r.done!.at) })}{r.done!.stale && ` ${t("Your answers or facts have changed since.")}`}</p>
        {r.mayAsk === "yes" ? <Again>{t("Read me anew")}</Again> : r.mayAsk === "paid" && r.done!.stale && <Link className="btn ghost sm" href="/app/billing">{t("A new read comes with a subscription")}</Link>}</div>}
    </section>
  );
}

function Around({ p, going }: { p: ProofProfile; going: boolean }) {
  return <Suspense fallback={<section className="part" id="around"><div className="sk" style={{ height: 24, width: 260 }} /><div className="sk" style={{ height: 180, marginTop: 16 }} /></section>}><Others p={p} going={going} /></Suspense>;
}
/** Occupations where what the person can do is asked for, with the evidence. */
async function Others({ p, going }: { p: ProofProfile; going: boolean }) {
  const t = await getT();
  // Lets the rest of the page go out first: the comparison keeps the processor busy for a second.
  await new Promise((r) => setTimeout(r, 0));
  const { others } = await around(p), n = ROLE_CHOICES.reduce((s, f) => s + f.roles.length, 0), names = (ks: string[]) => ks.map((k) => skillName(t, k)).join(", ");
  return (
    <section className="part" id="around"><h2>{t("Where else your skills are needed")}</h2>
      <p className="muted">{others.length ? t("We compared your skills with what employers ask for in {n} occupations. We count jobs one level lower, because that’s how people enter a new one.", { n }) : t("We compared your skills with {n} occupations and found no close one with enough jobs. If you add what you can do to the profile, the picture may change.", { n })}</p>
      {others.map((d: Direction) => <div key={d.role} className="todo"><div><h3>{d.role}</h3><p>{t("{jobs, plural, one{# live job} other{# live jobs}} for you in 30 days", { jobs: d.jobs })}{d.queue != null && t(", {queue} applications for a typical one", { queue: num(t, d.queue) })}</p>
        <p className="muted">{t("You already have: {has}.", { has: names(d.has) })} {d.lacks.length > 0 && t("They also ask for: {lacks}.", { lacks: names(d.lacks.map((l) => l.skill)) })}</p></div><Turn role={d.role} going={going} /></div>)}
    </section>
  );
}

function Start({ t, j }: { t: W; j: Journey }) {
  return (
    <div className="page slim"><Way t={t} at="start" />
      <div className="head"><div><h1>{t("You have a job")}</h1><p className="muted">{t("Congratulations. The cat is pleased too, though it doesn’t show.")}</p></div></div>
      <section className="part"><h2>{t("The first weeks there")}</h2><ul className="tips"><li>{t("Ask your manager on the first day what would make your first month a success, and write the answer down.")}</li><li>{t("Tell the other companies you were talking to that you’ve accepted an offer. You may meet again.")}</li><li>{t("Write a line about what you did every Friday. In a year it will be your CV.")}</li></ul></section>
      <section className="part"><h2>{t("Don’t pay for what you don’t need")}</h2><p>{rich(t, "Turn the renewal off in <a>Subscription</a>. If you bought three months and found a job sooner, part of the money is returned there too.", { a: (c) => <Link href="/app/billing">{c}</Link> })}</p></section>
      <div className="row" style={{ marginTop: 32 }}>{j.dueAt && j.dueAt > new Date() && <StillLooking />}</div>
      <details style={{ marginTop: 18 }}><summary>{t("Looking again? Begin a new way")}</summary><Talk v={j.need} /></details>
    </div>
  );
}
