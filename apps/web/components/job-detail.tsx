import Link from "next/link";
import { notFound } from "next/navigation";
import { type ProofProfile, GOOD_FIT, advice, fitLine, ghostScore, interviewPrep, match, replyLevel, replyLine, skillName, tier } from "@air/core";
import { decisionMap, loadDraft, rowToJob } from "@air/db";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { myAccess, payInfo } from "@/lib/pay";
import { conditions } from "@/lib/rows";
import { APP_STATUS, SENIORITY, SOURCE, WORKPLACE, ago, day, salary } from "@/lib/ui";
import { Icon } from "./icons";
import { Fold, JobRoom, Letter, TopBar } from "./job-room";
import { ReplyMark } from "./reply";

const dot = (s: string) => s.replace(/\.?$/, ".");

/** One vacancy, answered in the order a person asks: is it worth it, do I fit, what do I send. */
export async function JobDetail({ id, p, userId, preview, auto = false }: { id: string; p: ProofProfile; userId: string; /** Shown next to the list before anything is chosen. */ preview?: boolean; auto?: boolean }) {
  const [row] = await sql`select * from jobs where id = ${id}`;
  if (!row) notFound();
  const job = rowToJob(row as never), mine = confirmedOnly(p);
  const m = match(mine, job), g = ghostScore(job, { now: new Date() }), level = replyLevel(job), n = job.signals?.applications30d;
  const [draft, [app], decisions, a] = await Promise.all([loadDraft(sql, userId, id), sql<{ status: string; submitted_at: Date | null }[]>`select status, submitted_at from applications where user_id = ${userId} and job_id = ${id}`, decisionMap(sql, userId), myAccess(userId)]);
  const counted = a.plan === "free", info = counted ? await payInfo(userId) : null;
  const talking = app && ["viewed", "screen", "interview", "final"].includes(app.status);
  const fact = new Map(mine.facts.map((f) => [f.id, f.text])), skill = new Map(mine.skills.map((s) => [s.key, s]));
  // Skills proven by the same sentence stand together, so it is read once.
  const proven = new Map<string, string[]>();
  for (const k of m.matched) { const why = skill.get(k)?.proof.map((x) => fact.get(x)).find(Boolean) ?? ""; proven.set(why, [...(proven.get(why) ?? []), skillName(k)]); }
  const conds = conditions(job, m, { years: p.yearsExperience, english: p.englishLevel, seniority: p.seniority && SENIORITY[p.seniority] });
  const pay = salary(job.salary), fits = m.eligible && m.score >= GOOD_FIT, prep = talking ? interviewPrep(mine, job) : null;
  const total = m.matched.length + m.missing.length, met = m.matched.length, badConds = conds.filter((c) => c.ok === false), okConds = conds.filter((c) => c.ok !== false);
  const go = m.eligible && g.band !== "high" && tier(job, m) === "start";
  const answered = job.signals?.lastRespondedAt ? `Рекрутер востаннє відповідав ${ago(job.signals.lastRespondedAt)}` : "";
  const pitch = [m.read && total ? (m.missing.length ? `Маєш ${met} з ${total} навичок, які просять` : fitLine(m, skillName)) : "", replyLine(job), answered].filter(Boolean);
  const good = met + okConds.length;
  // How often they answer is said above already, and a posting pushed up again tells its age itself.
  const pushed = g.signals.some((s) => s.code === "bumped"), odd = g.signals.filter((s) => !["slow_responses", "fast_responses", "silent"].includes(s.code) && !(pushed && s.code.startsWith("age_")));
  return (
    <JobRoom key={id} id={id} url={job.applyUrl ?? job.url} source={SOURCE[job.source] ?? "сайті компанії"} decision={decisions.get(id)?.decision} sent={app?.status ?? null} closed={!!row.closed_at} auto={auto}
      plan={{ counted, left: a.freeLeft, info, pitch, weak: !fits || g.band === "high" || level === 1 }}
      letter={draft ? { edited: draft.edited, template: draft.source === "template", dropped: draft.dropped.filter((d) => d.where === "message").map((d) => d.text), cvLines: draft.cvLines.map((l) => l.text),
        lines: draft.message.map((l) => ({ text: l.text, facts: l.factIds.map((f) => fact.get(f)).filter((x): x is string => !!x) })) } : null}>
      <TopBar />
      {row.closed_at && <p className="notice">Вакансію вже закрили {day(row.closed_at)}.</p>}
      {preview ? <h2 className="vh1">{job.title}</h2> : <h1 className="vh1">{job.title}</h1>}
      <p className="job-sub">{job.company}, {WORKPLACE[job.workplace]!.toLowerCase()}{job.locations.length > 0 && `, ${job.locations.slice(0, 3).join(", ")}`}{pay && <>. <b className="nowrap">{pay}</b></>}</p>

      <section className={`verdict-big ${go ? "go" : fits ? "" : "calm"}`}>
        <span className="row"><ReplyMark level={level} label={false} /><b>{replyLine(job)}</b></span>
        <h2>{advice(job, m, g)}</h2>
        {!m.eligible && <p>{m.blockers.join(". ")}.</p>}
        {n != null && <div className="queue only-wide" aria-hidden="true">{Array.from({ length: Math.min(n, 120) }, (_, i) => <i key={i} />)}{n > 120 && <span className="small">і ще {n - 120}</span>}<i className="you" /></div>}
        <p className="small">{answered && `${answered}. `}{g.band !== "low" && odd.map((s) => dot(s.reason)).join(" ")}</p>
      </section>
      <p className="muted small src">Дані {SOURCE[job.source] ?? "сайту компанії"}, перевірено {ago(row.last_seen_at)}. <Link href="/how">Як рахуємо</Link></p>

      {prep && (
        <section className="part" id="interview">
          <h2>Підготовка до інтерв’ю</h2>
          <p className="muted">Зібрано з вимог вакансії і твоїх підтверджених фактів.</p>
          <div className="lines">
            {prep.strong.map((s) => <div key={s.skill} className="line"><span><b>Розкажи про {s.skill}</b><p>{s.facts.map(dot).join(" ")}</p></span></div>)}
            {prep.stories.map((s) => <div key={s} className="line"><span><b>Результат із цифрою</b><p>{s}</p></span></div>)}
            {prep.prepare.length > 0 && <div className="line"><span><b>Пригадай приклад</b><p>Ці навички є в резюме, але без прикладу: {prep.prepare.join(", ")}.</p></span></div>}
            {prep.gaps.length > 0 && <div className="line"><span><b>Можуть спитати про {prep.gaps.join(", ")}</b><p>Цього в резюме немає. Скажи чесно і назви найближче, що знаєш.</p></span></div>}
            <div className="line"><span><b>Спитай у них</b><p>{prep.ask.join(" ")}</p></span></div>
          </div>
        </section>
      )}

      <section className="part">
        <h2>{!m.read ? "Що вони просять" : m.missing.length ? `Маєш ${met} з ${total} навичок` : fitLine(m, skillName)}</h2>
        {!m.read && <p className="muted">Не змогли виписати навички з цього опису, тож дивимося на посаду, рівень і досвід. Вимоги прочитай нижче.</p>}
        <ul className="asks">
          {m.missing.map((k) => <li key={k} className="no"><Icon name="close" size={18} /><span><b>{skillName(k)}</b><span className="muted">просять, а в резюме немає</span></span></li>)}
          {badConds.map((c) => <li key={c.name} className="no"><Icon name="close" size={18} /><span><b>{c.name}: {c.asks}</b><span className="muted">{c.has.startsWith("не ") || c.has.startsWith("тобі") ? c.has : `у тебе ${c.has}`}</span></span></li>)}
        </ul>
        {m.missing.length > 0 && <p className="muted small" style={{ marginTop: 8 }}>Насправді є? <Link href="/app/profile#facts">Допиши факт</Link>, і він потрапить у відгук.</p>}
        {good > 0 && <Fold label={`Збігається: ${good}`}>
          <ul className="asks">
            {[...proven].map(([why, names]) => <li key={why || "-"}><Icon name="check" size={18} /><span><b>{names.join(", ")}</b><span className="muted">{why || <>у навичках є, прикладу немає. <Link href="/app/profile#facts">Додати</Link></>}</span></span></li>)}
            {okConds.map((c) => <li key={c.name} className={c.ok ? "" : "dunno"}>{c.ok ? <Icon name="check" size={18} /> : <span className="q" aria-hidden="true">?</span>}<span><b>{c.name}: {c.asks}</b><span className="muted">{c.has.startsWith("не ") || c.has.startsWith("тобі") ? c.has : `у тебе ${c.has}`}</span></span></li>)}
          </ul>
        </Fold>}
      </section>

      <section className="part" id="draft">
        <h2>Відгук</h2>
        {app && <p className="notice ok" role="status">Надіслано {day(app.submitted_at)}, стан: {(APP_STATUS[app.status] ?? "").toLowerCase()}. <Link href="/app/applications">До заявок</Link></p>}
        <Letter />
      </section>

      <section className="part">
        <h2>Опис вакансії</h2>
        <details><summary>Прочитати тут</summary><p className="descr">{job.description}</p></details>
      </section>
    </JobRoom>
  );
}
