import Link from "next/link";
import { notFound } from "next/navigation";
import { type ProofProfile, GOOD_FIT, advice, ghostScore, interviewPrep, match, plural, replyLevel, replyLine, skillName } from "@air/core";
import { decisionMap, loadDraft, rowToJob } from "@air/db";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { conditions } from "@/lib/rows";
import { APP_STATUS, SENIORITY, SOURCE, WORKPLACE, ago, day, salary } from "@/lib/ui";
import { Icon } from "./icons";
import { JobActions, Letter } from "./job-actions";
import { ReplyMark } from "./reply";

/** One vacancy, answered in the order a person asks: is it worth it, do I fit, what do I send. */
export async function JobDetail({ id, p, userId, next, preview }: { id: string; p: ProofProfile; userId: string; next: string | null; /** Shown next to the list before anything is chosen. */ preview?: boolean }) {
  const [row] = await sql`select * from jobs where id = ${id}`;
  if (!row) notFound();
  const job = rowToJob(row as never), mine = confirmedOnly(p);
  const m = match(mine, job), g = ghostScore(job, { now: new Date() }), level = replyLevel(job), n = job.signals?.applications30d;
  const [draft, [app], decisions] = await Promise.all([loadDraft(sql, userId, id), sql<{ status: string; submitted_at: Date | null }[]>`select status, submitted_at from applications where user_id = ${userId} and job_id = ${id}`, decisionMap(sql, userId)]);
  const talking = app && ["viewed", "screen", "interview", "final"].includes(app.status);
  const fact = new Map(mine.facts.map((f) => [f.id, f.text])), skill = new Map(mine.skills.map((s) => [s.key, s]));
  const asks = [...m.matched, ...m.missing].map((k) => {
    const proof = skill.get(k)?.proof.map((x) => fact.get(x)).find(Boolean);
    return { name: skillName(k), has: m.missing.includes(k) ? null : proof ?? "", ok: !m.missing.includes(k) };
  });
  const conds = conditions(job, m, { years: p.yearsExperience, english: p.englishLevel, seniority: p.seniority && SENIORITY[p.seniority] });
  const pay = salary(job.salary), good = m.eligible && m.score >= GOOD_FIT && level === 3, prep = talking ? interviewPrep(mine, job) : null;
  const met = asks.filter((a) => a.ok).length;
  return (
    <article>
      <JobActions id={id} url={job.url} source={SOURCE[job.source] ?? "сайті компанії"} decision={decisions.get(id)?.decision} sent={!!app} next={next} />
      {row.closed_at && <p className="notice">Вакансію вже закрили {day(row.closed_at)}.</p>}
      {preview ? <h2 className="vh1">{job.title}</h2> : <h1 className="vh1">{job.title}</h1>}
      <p style={{ marginTop: 8, fontSize: 17 }}>{job.company}, {WORKPLACE[job.workplace]!.toLowerCase()}{job.locations.length > 0 && `, ${job.locations.slice(0, 3).join(", ")}`}{pay && <>. <b>{pay}</b></>}</p>

      <section className={`verdict-big ${good && g.band !== "high" ? "go" : m.eligible && m.score >= GOOD_FIT ? "" : "calm"}`}>
        <span className="row"><ReplyMark level={level} label={false} /><b>{replyLine(job)}</b></span>
        <h2>{advice(job, m, g)}</h2>
        {!m.eligible && <p>{m.blockers.join(". ")}.</p>}
        {n != null && <div className="queue" aria-hidden="true">{Array.from({ length: Math.min(n, 120) }, (_, i) => <i key={i} />)}{n > 120 && <span className="small">і ще {n - 120}</span>}<i className="you" /></div>}
        <p className="small">{n != null && (n ? `${n} ${plural(n, "людина", "людини", "людей")} перед тобою за 30 днів. ` : "Перед тобою ще нікого. ")}{job.signals?.lastRespondedAt && `Рекрутер востаннє відповідав ${ago(job.signals.lastRespondedAt)}. `}{g.band !== "low" && g.signals.map((s) => s.reason.replace(/\.?$/, ".")).join(" ")}</p>
      </section>

      {prep && (
        <section className="part" id="interview">
          <h2>Підготовка до інтерв’ю</h2>
          <p className="muted">Зібрано з вимог вакансії і твоїх підтверджених фактів.</p>
          <div className="lines">
            {prep.strong.map((s) => <div key={s.skill} className="line"><span><b>Розкажи про {s.skill}</b><p>{s.facts.map((f) => f.replace(/\.?$/, ".")).join(" ")}</p></span></div>)}
            {prep.stories.map((s) => <div key={s} className="line"><span><b>Результат із цифрою</b><p>{s}</p></span></div>)}
            {prep.prepare.length > 0 && <div className="line"><span><b>Пригадай приклад</b><p>Ці навички є в резюме, але без прикладу: {prep.prepare.join(", ")}.</p></span></div>}
            {prep.gaps.length > 0 && <div className="line"><span><b>Можуть спитати про {prep.gaps.join(", ")}</b><p>Цього в резюме немає. Скажи чесно і назви найближче, що знаєш.</p></span></div>}
            <div className="line"><span><b>Спитай у них</b><p>{prep.ask.join(" ")}</p></span></div>
          </div>
        </section>
      )}

      <section className="part">
        <h2>{asks.length ? `Маєш ${met} з ${asks.length} потрібних навичок` : "Що вони просять"}</h2>
        {!asks.length && <p className="muted">В описі немає конкретних навичок, тому дивимося на посаду, рівень і досвід.</p>}
        <table className="asks">
          <thead><tr><th>Просять</th><th>У тебе</th><th className="st"><span className="vh">Збігається</span></th></tr></thead>
          <tbody>
            {asks.map((a) => <tr key={a.name} className={a.ok ? "" : "no"}><td>{a.name}</td><td>{a.has === null ? "немає в резюме" : a.has || <>є в навичках, але без прикладу. <Link href="/app/profile#facts">Додати приклад</Link></>}</td>
              <td className="st">{a.ok ? <span className="yes"><Icon name="check" /><span className="vh">так</span></span> : <span className="noo"><Icon name="close" size={17} /><span className="vh">ні</span></span>}</td></tr>)}
            {conds.map((c) => <tr key={c.name} className={c.ok === false ? "no" : ""}><td>{c.name}: {c.asks}</td><td>{c.has}</td>
              <td className="st">{c.ok === true ? <span className="yes"><Icon name="check" /><span className="vh">так</span></span> : c.ok === false ? <span className="noo"><Icon name="close" size={17} /><span className="vh">ні</span></span> : null}</td></tr>)}
          </tbody>
        </table>
      </section>

      <section className="part" id="draft">
        <h2>Відгук</h2>
        {app && <p className="notice ok" role="status">Надіслано {day(app.submitted_at)}, стан: {(APP_STATUS[app.status] ?? "").toLowerCase()}. <Link href="/app/applications">До заявок</Link></p>}
        <Letter key={id} id={id} url={job.applyUrl ?? job.url} sent={app?.status ?? null} edited={draft?.edited} template={draft?.source === "template"} dropped={draft?.dropped.filter((d) => d.where === "message").map((d) => d.text) ?? []}
          cvLines={draft?.cvLines.map((l) => l.text) ?? []} lines={draft ? draft.message.map((l) => ({ text: l.text, facts: l.factIds.map((f) => fact.get(f)).filter((x): x is string => !!x) })) : null} />
      </section>

      <section className="part">
        <h2>Опис вакансії</h2>
        <details><summary>Прочитати тут, {job.description.length > 1500 ? "повний текст" : "коротко"}</summary><p style={{ whiteSpace: "pre-wrap", marginTop: 12, maxWidth: "70ch" }}>{job.description}</p></details>
      </section>
    </article>
  );
}
