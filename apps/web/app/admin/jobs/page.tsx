import Link from "next/link";
import { REPLY_TEXT, type ReplyLevel, levelOf, plural } from "@air/core";
import { listJobs, listQueries, replyCoverage, statusKeys } from "@air/db";
import { Submit } from "@/components/client";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { SOURCE, ago } from "@/lib/ui";
import { closeJob, runTask, updateQuery } from "../actions";

const DONE = { task: "Передали фоновим задачам. Збір Djinni триває до пів години.", query: "Запит збережено, діятиме з наступного збору.", closed: "Вакансію прибрано." };

const SIZE = 20;

export const metadata = { title: "Вакансії" };

export default async function AdminJobs({ searchParams }: { searchParams: Promise<{ q?: string; source?: string; closed?: string; page?: string; done?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
  const [{ rows, total }, queries, keys, cover] = await Promise.all([listJobs(sql, { q: sp.q, source: sp.source, closed: sp.closed === "1", page, size: SIZE }), listQueries(sql), statusKeys(sql), replyCoverage(sql)]);
  const jooble = keys.get("worker")?.value.jooble === true;
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const href = (n: number) => `/admin/jobs?${new URLSearchParams({ ...(sp.q && { q: sp.q }), ...(sp.source && { source: sp.source }), ...(sp.closed && { closed: sp.closed }), page: String(n) })}`;
  const by = [3, 2, 1, 0].map((l) => ({ l: l as ReplyLevel, n: cover.filter((c) => levelOf(c.level) === l).reduce((x, c) => x + c.jobs, 0) })), open = by.reduce((x, b) => x + b.n, 0), known = open - by[3]!.n;
  return (
    <div className="page">
      <Flash text={!!sp.done && DONE[sp.done as keyof typeof DONE]} />
      <div className="head">
        <div><h1>Вакансії</h1><p className="muted">{open} відкритих. Чи відповідають, знаємо про {known}{open > 0 && `, це ${Math.round((100 * known) / open)}%`}.</p></div>
        <div className="row">
          <form action={runTask}><input type="hidden" name="kind" value="crawl_djinni" /><Submit className="btn sm">Зібрати Djinni зараз</Submit></form>
          <form action={runTask}><input type="hidden" name="kind" value="enrich_djinni" /><Submit className="btn ghost sm">Оновити дані про відповіді</Submit></form>
          {jooble && <form action={runTask}><input type="hidden" name="kind" value="crawl_jooble" /><Submit className="btn ghost sm">Зібрати Jooble</Submit></form>}
        </div>
      </div>
      {open > 0 && <div className="cover" role="img" aria-label={by.map((b) => `${REPLY_TEXT[b.l]}: ${b.n}`).join(". ")}>{by.filter((b) => b.n).map((b) => <div key={b.l} className={`c${b.l}`} style={{ flexGrow: b.n }}><i /><span><b>{b.n}</b> {REPLY_TEXT[b.l].toLowerCase()}</span></div>)}</div>}

      <section className="part"><h2>Знайти вакансію</h2>
        <form className="row" action="/admin/jobs" style={{ flexWrap: "wrap" }}>
          <input type="search" name="q" defaultValue={sp.q} placeholder="Посада або компанія" aria-label="Пошук вакансії" style={{ maxWidth: 340 }} />
          <select name="source" defaultValue={sp.source ?? ""} aria-label="Джерело" style={{ width: "auto" }}><option value="">Усі джерела</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="inline"><input type="checkbox" name="closed" value="1" defaultChecked={sp.closed === "1"} />Закриті</label>
          <button className="btn ghost sm">Показати</button><span className="muted small">Знайдено {total}</span>
        </form>
        <div className="table"><table>
          <thead><tr><th>Вакансія</th><th className="opt">Джерело</th><th className="opt">З’явилась</th><th>Відгуків</th><th /></tr></thead>
          <tbody>{rows.map((j) => (
            <tr key={j.id}><td><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a><br /><span className="muted small">{j.company}{(j.ghost ?? 0) >= 60 && ", схожа на порожню"}</span></td><td className="opt">{SOURCE[j.source] ?? j.source}</td><td className="nowrap opt">{ago(j.firstSeenAt)}</td><td>{j.applications ?? "немає даних"}</td>
              <td className="r">{!j.closed && <form action={closeJob}><input type="hidden" name="job" value={j.id} /><Submit className="btn quiet sm">Прибрати</Submit></form>}</td></tr>
          ))}</tbody>
        </table></div>
        {!rows.length && <p className="muted" style={{ marginTop: 12 }}>Нічого не знайшли. <Link href="/admin/jobs">Скинути пошук</Link></p>}
        {pages > 1 && <nav className="between" aria-label="Сторінки" style={{ marginTop: 16 }}>{page > 1 ? <Link className="btn ghost sm" href={href(page - 1)}>Попередня</Link> : <span />}<span className="muted">{page} з {pages}</span>{page < pages ? <Link className="btn ghost sm" href={href(page + 1)}>Наступна</Link> : <span />}</nav>}
      </section>

      <section className="part" id="queries">
        <h2>Що збираємо</h2>
        <p className="muted">Для Djinni це назва категорії, як на сайті. {jooble ? "Для Jooble пошуковий запит." : "Запити для Jooble з’являться тут, коли буде ключ API."} Збір двічі на день, о 5:00 і 14:00 за Києвом.</p>
        <div className="table"><table>
          <thead><tr><th>Запит</th><th className="opt">Останній збір</th><th>Сторінок і стан</th></tr></thead>
          <tbody>{queries.filter((q) => q.source !== "dou" && (jooble || q.source !== "jooble")).map((q) => (
            <tr key={`${q.source}:${q.query}`}>
              <td><b>{q.query}</b><br /><span className="muted small">{SOURCE[q.source]}</span></td><td className="opt">{ago(q.lastAt)}{q.error ? <><br /><span className="small" style={{ color: "var(--bad)" }}>{q.error.slice(0, 80)}</span></> : q.seen != null && <span className="muted">, {q.seen} {plural(q.seen, "вакансія", "вакансії", "вакансій")}</span>}</td>
              <td><form action={updateQuery} className="row"><input type="hidden" name="source" value={q.source} /><input type="hidden" name="query" value={q.query} />
                <input type="number" name="pages" min={1} max={20} defaultValue={q.pages} aria-label={`Сторінок для ${q.query}`} style={{ width: 76, minHeight: 36, padding: "4px 8px" }} />
                <label className="inline" style={{ margin: 0 }}><input type="checkbox" name="active" defaultChecked={q.active} />збирати</label><Submit className="btn ghost sm">Зберегти</Submit></form></td>
            </tr>
          ))}</tbody>
        </table></div>
        <h3 style={{ margin: "24px 0 10px" }}>Додати запит</h3>
        <form action={updateQuery} className="row">
          <select name="source" aria-label="Джерело" style={{ width: "auto" }}><option value="djinni">Djinni</option>{jooble && <option value="jooble">Jooble</option>}</select>
          <input type="text" name="query" required maxLength={80} placeholder="Golang" aria-label="Запит" style={{ maxWidth: 240 }} />
          <input type="hidden" name="pages" value="5" /><input type="hidden" name="active" value="on" /><Submit className="btn ghost">Додати</Submit>
        </form>
      </section>
    </div>
  );
}
