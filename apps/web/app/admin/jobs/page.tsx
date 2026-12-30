import Link from "next/link";
import { PAGE, listJobs, listQueries, statusKeys } from "@air/db";
import { Submit } from "@/components/client";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { SOURCE, ago, fullDay } from "@/lib/ui";
import { closeJob, runTask, updateQuery } from "../actions";

const DONE = { task: "Передали фоновим задачам. Збір Djinni триває до пів години.", query: "Запит збережено, діятиме з наступного збору.", closed: "Вакансію прибрано." };

export default async function AdminJobs({ searchParams }: { searchParams: Promise<{ q?: string; source?: string; closed?: string; page?: string; done?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
  const [{ rows, total }, queries, keys] = await Promise.all([listJobs(sql, { q: sp.q, source: sp.source, closed: sp.closed === "1", page }), listQueries(sql), statusKeys(sql)]);
  const jooble = keys.get("worker")?.value.jooble === true;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (n: number) => `/admin/jobs?${new URLSearchParams({ ...(sp.q && { q: sp.q }), ...(sp.source && { source: sp.source }), ...(sp.closed && { closed: sp.closed }), page: String(n) })}`;
  return (
    <>
      <div className="between">
        <h1>Вакансії</h1>
        <div className="row">
          <form action={runTask}><input type="hidden" name="kind" value="crawl_djinni" /><Submit className="btn ghost sm">Зібрати Djinni зараз</Submit></form>
          <form action={runTask}><input type="hidden" name="kind" value="enrich_djinni" /><Submit className="btn ghost sm">Оновити статистику</Submit></form>
          {jooble && <form action={runTask}><input type="hidden" name="kind" value="crawl_jooble" /><Submit className="btn ghost sm">Зібрати Jooble зараз</Submit></form>}
        </div>
      </div>
      {sp.done && sp.done in DONE && <p className="notice ok" role="status">{DONE[sp.done as keyof typeof DONE]}</p>}
      <form className="filters" action="/admin/jobs">
        <input type="search" name="q" defaultValue={sp.q} placeholder="Посада або компанія" aria-label="Пошук вакансії" />
        <select name="source" defaultValue={sp.source ?? ""} aria-label="Джерело"><option value="">Усі джерела</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label className="inline"><input type="checkbox" name="closed" value="1" defaultChecked={sp.closed === "1"} />Закриті</label>
        <button className="btn ghost">Показати</button>
      </form>
      <div className="card scroll">
        <p className="muted small">Знайдено {total}</p>
        <table>
          <thead><tr><th>Вакансія</th><th>Джерело</th><th>Зʼявилась</th><th>Бачили</th><th>Відгуків</th><th>Ризик</th><th /></tr></thead>
          <tbody>{rows.map((j) => (
            <tr key={j.id}>
              <td><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a><br /><span className="muted small">{j.company}</span></td><td>{SOURCE[j.source] ?? j.source}</td>
              <td className="num">{fullDay(j.firstSeenAt)}</td><td className="nowrap">{ago(j.lastSeenAt)}</td><td className="num">{j.applications ?? "немає"}</td><td className="num">{j.ghost ?? 0}</td>
              <td>{!j.closed && <form action={closeJob}><input type="hidden" name="job" value={j.id} /><Submit className="btn ghost sm">Прибрати</Submit></form>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {pages > 1 && <nav className="pager" aria-label="Сторінки">{page > 1 ? <Link href={href(page - 1)}>Попередня</Link> : <span />}<span className="muted">{page} з {pages}</span>{page < pages ? <Link href={href(page + 1)}>Наступна</Link> : <span />}</nav>}
      <section className="card scroll" id="queries">
        <h2>Що збираємо</h2>
        <p className="muted">Для Djinni це назва категорії, як на сайті. Для Jooble пошуковий запит.</p>
        <table>
          <thead><tr><th>Джерело</th><th>Запит</th><th>Останній збір</th><th>Сторінок і стан</th></tr></thead>
          <tbody>{queries.filter((q) => q.source !== "dou").map((q) => (
            <tr key={`${q.source}:${q.query}`}>
              <td>{SOURCE[q.source]}</td><td>{q.query}</td><td>{ago(q.lastAt)}{q.error ? <><br /><span className="small" style={{ color: "var(--bad)" }}>{q.error.slice(0, 80)}</span></> : q.seen != null && <span className="muted">, {q.seen} вакансій</span>}</td>
              <td><form action={updateQuery} className="row"><input type="hidden" name="source" value={q.source} /><input type="hidden" name="query" value={q.query} />
                <input type="number" name="pages" min={1} max={20} defaultValue={q.pages} aria-label={`Сторінок для ${q.query}`} style={{ width: 76, minHeight: 36, padding: "4px 8px" }} />
                <label className="inline" style={{ margin: 0 }}><input type="checkbox" name="active" defaultChecked={q.active} />збирати</label><Submit className="btn ghost sm">Зберегти</Submit></form></td>
            </tr>
          ))}</tbody>
        </table>
        <h3>Додати запит</h3>
        <form action={updateQuery} className="row">
          <select name="source" aria-label="Джерело" style={{ width: "auto" }}><option value="djinni">Djinni</option><option value="jooble">Jooble</option></select>
          <input type="text" name="query" required maxLength={80} placeholder="Golang" aria-label="Запит" style={{ maxWidth: 240 }} />
          <input type="hidden" name="pages" value="5" /><input type="hidden" name="active" value="on" /><Submit className="btn ghost">Додати</Submit>
        </form>
      </section>
    </>
  );
}
