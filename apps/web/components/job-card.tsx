import Link from "next/link";
import { type DigestItem, SKIP_REASONS, plural, skillName } from "@air/core";
import { RESPONSE, SOURCE, WORKPLACE, salary } from "@/lib/ui";
import { decideJob } from "@/app/actions";

export function Score({ value }: { value: number }) {
  return <div className={`score ${value >= 75 ? "hi" : value >= 55 ? "mid" : ""}`}>{value}<small>збіг</small></div>;
}

export function JobTags({ job }: { job: DigestItem["job"] }) {
  const s = job.signals ?? {}, pay = salary(job.salary);
  return (
    <div className="tags">
      {s.responseActivity && <span className={`tag ${/high/i.test(s.responseActivity) ? "ok" : s.responseActivity === "Low" ? "warn" : ""}`}>рекрутер відповідає {RESPONSE[s.responseActivity] ?? "по-різному"}</span>}
      {s.applications30d != null && <span className={`tag ${s.applications30d > 150 ? "warn" : ""}`}>{s.applications30d} {plural(s.applications30d, "відгук", "відгуки", "відгуків")}</span>}
      {pay && <span className="tag">{pay}</span>}
      <span className="tag">{SOURCE[job.source] ?? "Сайт компанії"}</span>
    </div>
  );
}

/** One vacancy in a list, with what fits, what is missing, and quick "save" / "not for me". */
export function JobCard({ item, decision, back }: { item: DigestItem; decision?: string; back?: string }) {
  const { job, match: m } = item;
  const hidden = <><input type="hidden" name="job" value={job.id} />{back && <input type="hidden" name="back" value={back} />}</>;
  return (
    <article className="card job">
      <Score value={m.score} />
      <div className="body">
        <h2><Link href={`/app/jobs/${encodeURIComponent(job.id)}`}>{job.title}</Link></h2>
        <p className="muted">{job.company} · {WORKPLACE[job.workplace]}</p>
        <JobTags job={job} />
        {m.matched.length > 0 && <p><b>Є в тебе:</b> {m.matched.slice(0, 6).map(skillName).join(", ")}</p>}
        {m.missing.length > 0 && <p><b>Бракує:</b> {m.missing.slice(0, 4).map(skillName).join(", ")}</p>}
        {back && (
          <div className="row">
            {decision ? (
              <form action={decideJob} className="row">
                {hidden}<span className="muted small">{decision === "save" ? "Збережено" : decision === "skip" ? "Приховано" : "Обрано для заявки"}</span>
                {decision !== "apply" && <button className="link small" type="submit">Скасувати</button>}
              </form>
            ) : (
              <>
                <form action={decideJob}>{hidden}<button className="btn ghost sm" name="decision" value="save">Зберегти</button></form>
                <details className="menu">
                  <summary className="btn ghost sm">Не те</summary>
                  <form action={decideJob}>
                    {hidden}<input type="hidden" name="decision" value="skip" />
                    {Object.entries(SKIP_REASONS).map(([k, t]) => <button key={k} className="btn ghost sm" name="reason" value={k}>{t}</button>)}
                  </form>
                </details>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
