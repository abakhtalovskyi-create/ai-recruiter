import type { Metadata } from "next";
import Link from "next/link";
import { type CvExtraction, personReport } from "@air/core";
import { loadProfile } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { currentJobs } from "@/lib/jobs";
import { renderMarkdown } from "@/lib/markdown";

export const metadata: Metadata = { title: "Звіт" };

export default async function Report() {
  const user = await requireUser();
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) {
    return <><h1>Звіт</h1><div className="card"><p>Звіт зʼявиться, щойно ти завантажиш резюме і підтвердиш факти.</p><Link className="btn" href="/app">Продовжити</Link></div></>;
  }
  const [x] = await sql<{ extraction: CvExtraction | null }[]>`select extraction from cv_uploads where user_id = ${user.id} and extraction is not null order by created_at desc limit 1`;
  const jobs = await currentJobs();
  if (!jobs.length) return <><h1>Звіт</h1><div className="card"><p>Ще не зібрали вакансії, тому порівнювати поки ні з чим. Зазирни за кілька годин.</p></div></>;
  const { markdown, diagnostic } = personReport(confirmedOnly(p), jobs, { now: new Date(), questions: x?.extraction?.gaps_to_ask });
  return (
    <>
      {/* renderMarkdown escapes any HTML that came in with job data */}
      <article className="report" dangerouslySetInnerHTML={{ __html: renderMarkdown(markdown) }} />
      <div className="row">
        {diagnostic.eligible > 0 ? <Link className="btn" href="/app/jobs">Перейти до вакансій</Link> : <Link className="btn" href="/app/profile">Розширити пошук у профілі</Link>}
        <span className="muted small">Вакансії оновлюємо двічі на день, звіт рахуємо щоразу заново.</span>
      </div>
    </>
  );
}
