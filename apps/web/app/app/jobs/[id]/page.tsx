import Link from "next/link";
import { notFound } from "next/navigation";
import { ghostScore, match, skillName } from "@air/core";
import { loadDraft, loadProfile, rowToJob } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { applied, generateDraft } from "../../../actions";

export const dynamic = "force-dynamic";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = decodeURIComponent((await params).id);
  const [row] = await sql`select * from jobs where id = ${id}`;
  if (!row) notFound();
  const job = rowToJob(row as never);
  const p = await loadProfile(sql, user.id);
  if (!p) notFound();
  const m = match(confirmedOnly(p), job), g = ghostScore(job, { now: new Date() });
  const draft = await loadDraft(sql, user.id, id);
  const [app] = await sql`select status from applications where user_id = ${user.id} and job_id = ${id}`;
  const text = draft ? draft.message.map((l) => l.text).join(" ") : "";

  return (
    <>
      <p><Link href="/app/applications">← Мої заявки</Link></p>
      <h1>{job.title}</h1>
      <p className="muted">{job.company} · <a href={job.url} target="_blank" rel="noopener noreferrer">відкрити вакансію</a></p>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Чому підходить</h2>
        <p>Збіг {m.score} зі 100.{m.matched.length ? ` Є в тебе: ${m.matched.map(skillName).join(", ")}.` : ""}</p>
        {m.missing.length > 0 && <p>Бракує: {m.missing.map(skillName).join(", ")}. Не пиши про це у відгуку, якщо цього немає.</p>}
        {g.signals.length > 0 && <p className="muted">Ризик «порожньої» вакансії: {g.band === "low" ? "низький" : g.band === "medium" ? "середній" : "високий"}. {g.signals.map((s) => s.reason.replace(/\.?$/, ".")).join(" ")}</p>}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Відгук</h2>
        {!draft && <p className="muted">Складемо текст лише з підтверджених фактів твого резюме.</p>}
        {draft && (
          <>
            <label htmlFor="msg">Текст для рекрутера (можна редагувати перед надсиланням)</label>
            <textarea id="msg" rows={7} defaultValue={text} />
            <h3>Що підкреслити в резюме для цієї вакансії</h3>
            <ul>{draft.cvLines.map((l, i) => <li key={i}>{l.text}</li>)}</ul>
            {draft.source === "template" && <p className="muted">Це чернетка з твоїх фактів без AI-переписування.</p>}
          </>
        )}
        <form action={generateDraft}>
          <input type="hidden" name="job" value={id} />
          <button className="btn ghost" type="submit">{draft ? "Скласти заново" : "Скласти відгук"}</button>
        </form>
      </section>

      <section className="card">
        {app ? <p>Ти вже подався. Статус: {app.status}. <Link href="/app/applications">До трекера</Link></p> : (
          <form action={applied}>
            <input type="hidden" name="job" value={id} />
            <p>Подайся на сайті вакансії, а потім натисни кнопку: нагадаємо про фоллоу-ап через 7 днів.</p>
            <button className="btn" type="submit">Я подався</button>
          </form>
        )}
      </section>
    </>
  );
}
