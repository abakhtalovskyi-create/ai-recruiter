import Link from "next/link";
import { type CvExtraction, personReport } from "@air/core";
import { loadProfile, openJobs } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { renderMarkdown } from "@/lib/markdown";

export const dynamic = "force-dynamic";

export default async function Report() {
  const user = await requireUser();
  const p = await loadProfile(sql, user.id);
  if (!p || !p.facts.length) return <p>Спершу завантаж резюме. <Link href="/app">До кабінету</Link></p>;
  if (!p.facts.some((f) => f.confirmed)) return <p>Підтверди хоча б кілька фактів, щоб ми порахували збіги. <Link href="/app/profile">До профілю</Link></p>;

  const now = new Date();
  const jobs = await openJobs(sql, { days: 30, now });
  const [x] = await sql<{ extraction: CvExtraction | null }[]>`select extraction from cv_uploads where user_id = ${user.id} and extraction is not null order by created_at desc limit 1`;
  // Only confirmed facts count as proof of a skill.
  const confirmed = new Set(p.facts.filter((f) => f.confirmed).map((f) => f.id));
  const profile = { ...p, skills: p.skills.map((s) => ({ ...s, proof: s.proof.filter((id) => confirmed.has(id)) })) };
  const { markdown, diagnostic } = personReport(profile, jobs, { now, questions: x?.extraction?.gaps_to_ask });
  const html = renderMarkdown(markdown);

  return (
    <>
      <p className="muted">Вакансії оновлюємо двічі на день, звіт рахується щоразу заново.</p>
      {/* renderMarkdown escapes any HTML that came in with job data */}
      <article className="report" dangerouslySetInnerHTML={{ __html: html }} />
      {diagnostic.best.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Скласти відгук</h2>
          <p className="muted">Текст лише з твоїх підтверджених фактів, під конкретну вакансію.</p>
          <ul>{diagnostic.best.map((b) => (
            <li key={b.job.id}><Link href={`/app/jobs/${encodeURIComponent(b.job.id)}`}>{b.job.title}</Link> · {b.job.company}</li>
          ))}</ul>
        </section>
      )}
      <p><Link href="/app/profile">Змінити профіль</Link></p>
    </>
  );
}
