import type { Metadata } from "next";
import Link from "next/link";
import { LIGHT_NAME, type ReplyLevel, levelOf } from "@air/core";
import { listJobs, listQueries, replyCoverage, statusKeys } from "@air/db";
import { Submit } from "@/components/client";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { SOURCE, ago } from "@/lib/ui";
import { closeJob, runTask, updateQuery } from "../actions";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

const DONE = { task: msg("Passed to background tasks. The crawl takes up to half an hour."), query: msg("The query is saved, it works from the next crawl."), closed: msg("The job is removed.") };

const SIZE = 20;

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Jobs") });

export default async function AdminJobs({ searchParams }: { searchParams: Promise<{ q?: string; source?: string; closed?: string; page?: string; done?: string }> }) {
  const t = await getT();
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
      <Flash text={!!sp.done && t(DONE[sp.done as keyof typeof DONE])} />
      <div className="head">
        <div><h1>{t("Jobs")}</h1><p className="muted">{t("{open} open. We know whether {known} of them answer{open2}.", { open, known, open2: open > 0 && t(", which is {open}%", { open: Math.round((100 * known) / open) }) })}</p></div>
        <div className="row">
          <form action={runTask}><input type="hidden" name="kind" value="crawl_djinni" /><Submit className="btn sm">{t("Crawl Djinni now")}</Submit></form>
          <form action={runTask}><input type="hidden" name="kind" value="enrich_djinni" /><Submit className="btn ghost sm">{t("Update reply ratings")}</Submit></form>
          <form action={runTask}><input type="hidden" name="kind" value="crawl_boards" /><Submit className="btn ghost sm">{t("Crawl company pages")}</Submit></form>
          <form action={runTask}><input type="hidden" name="kind" value="crawl_feeds" /><Submit className="btn ghost sm">{t("Crawl job sites")}</Submit></form>
          {jooble && <form action={runTask}><input type="hidden" name="kind" value="crawl_jooble" /><Submit className="btn ghost sm">{t("Crawl Jooble")}</Submit></form>}
        </div>
      </div>
      {open > 0 && <div className="cover" role="img" aria-label={by.map((b) => `${t(LIGHT_NAME[b.l])}: ${b.n}`).join(". ")}>{by.filter((b) => b.n).map((b) => <div key={b.l} className={`c${b.l}`} style={{ flexGrow: b.n }}><i /><span><b>{b.n}</b> {t(LIGHT_NAME[b.l]).toLowerCase()}</span></div>)}</div>}

      <section className="part"><h2>{t("Find a job")}</h2>
        <form className="row" action="/admin/jobs" style={{ flexWrap: "wrap" }}>
          <input type="search" name="q" defaultValue={sp.q} placeholder={t("Job title or company")} aria-label={t("Job search")} style={{ maxWidth: 340 }} />
          <select name="source" defaultValue={sp.source ?? ""} aria-label={t("Source")} style={{ width: "auto" }}><option value="">{t("All sources")}</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="inline">{rich(t, "{input}Closed", { input: <input type="checkbox" name="closed" value="1" defaultChecked={sp.closed === "1"} /> })}</label>
          <button className="btn ghost sm">{t("Show")}</button><span className="muted small">{t("{total} found", { total })}</span>
        </form>
        <div className="table"><table>
          <thead><tr><th>{t("Job")}</th><th className="opt">{t("Source")}</th><th className="opt">{t("Appeared")}</th><th>{t("Applicants")}</th><th /></tr></thead>
          <tbody>{rows.map((j) => (
            <tr key={j.id}><td><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a><br /><span className="muted small">{j.company}{(j.ghost ?? 0) >= 60 && t(", looks empty")}</span></td><td className="opt">{SOURCE[j.source] ?? j.source}</td><td className="nowrap opt">{ago(t, j.firstSeenAt)}</td><td>{j.applications ?? t("no data")}</td>
              <td className="r">{!j.closed && <form action={closeJob}><input type="hidden" name="job" value={j.id} /><Submit className="btn quiet sm">{t("Remove")}</Submit></form>}</td></tr>
          ))}</tbody>
        </table></div>
        {!rows.length && <p className="muted" style={{ marginTop: 12 }}>{rich(t, "Nothing found. <a>Reset the search</a>", { a: (c) => <Link href="/admin/jobs">{c}</Link> })}</p>}
        {pages > 1 && <nav className="between" aria-label={t("Pages")} style={{ marginTop: 16 }}>{page > 1 ? <Link className="btn ghost sm" href={href(page - 1)}>{t("Previous")}</Link> : <span />}<span className="muted">{t("{page} of {pages}", { page, pages })}</span>{page < pages ? <Link className="btn ghost sm" href={href(page + 1)}>{t("Next##page")}</Link> : <span />}</nav>}
      </section>

      <section className="part" id="queries">
        <h2>{t("What we crawl")}</h2>
        <p className="muted">{t("For Djinni it’s the category name, as on the site. {jooble} Crawled twice a day, at 5:00 and 14:00 Kyiv time.", { jooble: jooble ? t("For Jooble it’s a search query.") : t("Queries for Jooble will appear here once there is an API key.") })}</p>
        <div className="table"><table>
          <thead><tr><th>{t("Query")}</th><th className="opt">{t("Last crawl")}</th><th>{t("Pages and state")}</th></tr></thead>
          <tbody>{queries.filter((q) => q.source !== "dou" && (jooble || q.source !== "jooble")).map((q) => (
            <tr key={`${q.source}:${q.query}`}>
              <td><b>{q.query}</b><br /><span className="muted small">{SOURCE[q.source]}</span></td><td className="opt">{ago(t, q.lastAt)}{q.error ? <><br /><span className="small" style={{ color: "var(--bad)" }}>{q.error.slice(0, 80)}</span></> : q.seen != null && <span className="muted">, {q.seen} {t("{seen, plural, one{job} other{jobs}}", { seen: q.seen })}</span>}</td>
              <td><form action={updateQuery} className="row"><input type="hidden" name="source" value={q.source} /><input type="hidden" name="query" value={q.query} />
                <input type="number" name="pages" min={1} max={20} defaultValue={q.pages} aria-label={t("Pages for {query}", { query: q.query })} style={{ width: 76, minHeight: 36, padding: "4px 8px" }} />
                <label className="inline" style={{ margin: 0 }}>{rich(t, "{input}crawl", { input: <input type="checkbox" name="active" defaultChecked={q.active} /> })}</label><Submit className="btn ghost sm">{t("Save")}</Submit></form></td>
            </tr>
          ))}</tbody>
        </table></div>
        <h3 style={{ margin: "24px 0 10px" }}>{t("Add a query")}</h3>
        <form action={updateQuery} className="row">
          <select name="source" aria-label={t("Source")} style={{ width: "auto" }}><option value="djinni">Djinni</option>{jooble && <option value="jooble">Jooble</option>}</select>
          <input type="text" name="query" required maxLength={80} placeholder="Golang" aria-label={t("Query")} style={{ maxWidth: 240 }} />
          <input type="hidden" name="pages" value="5" /><input type="hidden" name="active" value="on" /><Submit className="btn ghost">{t("Add")}</Submit>
        </form>
      </section>
    </div>
  );
}
