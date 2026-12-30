import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ghostScore, interviewPrep, match, skillName } from "@air/core";
import { decisionMap, loadDraft, loadProfile, rowToJob } from "@air/db";
import { CopyField, Submit } from "@/components/client";
import { JobTags, Score } from "@/components/job-card";
import { Notice } from "@/components/notice";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { APP_STATUS, WORKPLACE, day } from "@/lib/ui";
import { applied, decideJob, generateDraft } from "../../../actions";

export const metadata: Metadata = { title: "Вакансія" };

const RISK = { low: "низький", medium: "середній", high: "високий" } as const;

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const { error } = await searchParams;
  let id: string;
  try { id = decodeURIComponent((await params).id); } catch { notFound(); }
  const [row] = await sql`select * from jobs where id = ${id}`;
  if (!row) notFound();
  const job = rowToJob(row as never);
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) redirect("/app");
  const mine = confirmedOnly(p);
  const m = match(mine, job), g = ghostScore(job, { now: new Date() });
  const draft = await loadDraft(sql, user.id, id);
  const [app] = await sql<{ status: string; submitted_at: Date | null }[]>`select status, submitted_at from applications where user_id = ${user.id} and job_id = ${id}`;
  const decision = (await decisionMap(sql, user.id)).get(id)?.decision;
  const prep = interviewPrep(mine, job);
  const talking = app && ["viewed", "screen", "interview", "final"].includes(app.status);
  const field = <input type="hidden" name="job" value={id} />;

  return (
    <>
      <p><Link href="/app/jobs">Усі вакансії</Link></p>
      <Notice error={error} />
      {row.closed_at && <p className="notice warn">Вакансію вже закрили {day(row.closed_at)}.</p>}
      <section className="card job">
        <Score value={m.score} />
        <div className="body">
          <h1 style={{ marginBottom: 4 }}>{job.title}</h1>
          <p className="muted">{job.company} · {WORKPLACE[job.workplace]}{job.locations.length > 0 && ` · ${job.locations.slice(0, 3).join(", ")}`}</p>
          <JobTags job={job} />
          <div className="row">
            <a className="btn" href={job.url} target="_blank" rel="noopener noreferrer">Відкрити вакансію</a>
            {!app && <form action={decideJob}>{field}{decision === "save"
              ? <button className="btn ghost">Прибрати зі збережених</button>
              : <button className="btn ghost" name="decision" value="save">Зберегти</button>}</form>}
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Чому такий збіг</h2>
        {!m.eligible && <p className="notice warn">Зараз ця вакансія не проходить твої умови: {m.blockers.join("; ").toLowerCase()}.</p>}
        {m.matched.length > 0 && <p><b>Є в тебе:</b> {m.matched.map(skillName).join(", ")}</p>}
        {m.missing.length > 0 && <p><b>Бракує:</b> {m.missing.map(skillName).join(", ")}. Якщо досвід є, додай його в резюме. Якщо ні, у відгуку про це не пишемо.</p>}
        {m.unproven.length > 0 && <p><b>Без прикладу в резюме:</b> {m.unproven.map(skillName).join(", ")}. Один рядок із результатом для кожної підніме збіг.</p>}
        {!m.matched.length && !m.missing.length && <p>В описі немає конкретних навичок, тому збіг рахуємо за посадою, рівнем і досвідом.</p>}
        <p className="muted small">Ризик, що вакансія «порожня»: {RISK[g.band]}.{g.signals.length > 0 && ` ${g.signals.map((s) => s.reason.replace(/\.?$/, ".")).join(" ")}`}</p>
      </section>

      {talking && (
        <section className="card" id="interview">
          <h2>Підготовка до інтервʼю</h2>
          <p className="muted">Зібрано з вимог вакансії і твоїх підтверджених фактів.</p>
          {prep.strong.length > 0 && <><h3>Про що розповісти</h3><ul>{prep.strong.map((s) => <li key={s.skill}><b>{s.skill}:</b> {s.facts.map((f) => f.replace(/\.?$/, ".")).join(" ")}</li>)}</ul></>}
          {prep.stories.length > 0 && <><h3>Результати з цифрами</h3><ul>{prep.stories.map((s) => <li key={s}>{s}</li>)}</ul></>}
          {prep.prepare.length > 0 && <><h3>Пригадай приклад</h3><p>У резюме є ці навички, але без прикладу: {prep.prepare.join(", ")}.</p></>}
          {prep.gaps.length > 0 && <><h3>Про що можуть спитати</h3><p>Цього в резюме немає: {prep.gaps.join(", ")}. Скажи чесно, що такого досвіду ще немає, і назви найближче, що знаєш.</p></>}
          <h3>Що спитати в них</h3><ul>{prep.ask.map((q) => <li key={q}>{q}</li>)}</ul>
        </section>
      )}

      <section className="card" id="draft">
        <h2>Відгук</h2>
        {draft ? (
          <>
            <label htmlFor="msg">Текст для рекрутера</label>
            <textarea id="msg" rows={8} defaultValue={draft.message.map((l) => l.text).join(" ")} aria-describedby="msg-hint" />
            <p id="msg-hint" className="hint">Кожне речення про тебе спирається на підтверджений факт. Перечитай і зміни під себе перед надсиланням.</p>
            {draft.cvLines.length > 0 && <><h3>Що підняти вище в резюме</h3><ul>{draft.cvLines.map((l, i) => <li key={i}>{l.text}</li>)}</ul></>}
            {draft.source === "template" && <p className="muted small">Складено за шаблоном із твоїх фактів, без AI.</p>}
          </>
        ) : <p className="muted">Складемо текст лише з підтверджених фактів твого резюме, мовою вакансії.</p>}
        <div className="row">
          {draft && <CopyField target="msg">Скопіювати текст</CopyField>}
          <form action={generateDraft}>{field}<Submit className={draft ? "btn ghost" : "btn"} busy="Складаємо, це може зайняти до двох хвилин…">{draft ? "Скласти заново" : "Скласти відгук"}</Submit></form>
        </div>
      </section>

      <section className="card">
        {app ? <p>Заявку надіслано {day(app.submitted_at)}. Стан: {(APP_STATUS[app.status] ?? "").toLowerCase()}. <Link href="/app/applications">До заявок</Link></p> : (
          <form action={applied}>
            {field}
            <h2>Заявку вже надіслано?</h2>
            <p className="muted">Познач, і заявка зʼявиться в трекері. Через 7 днів нагадаємо спитати про відповідь.</p>
            <Submit className="btn ghost">Заявку надіслано</Submit>
          </form>
        )}
      </section>
    </>
  );
}
