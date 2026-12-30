import type { Metadata } from "next";
import Link from "next/link";
import { normalise, plural } from "@air/core";
import { loadProfile } from "@air/db";
import { JobCard } from "@/components/job-card";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rankedFor } from "@/lib/ranked";

export const metadata: Metadata = { title: "Вакансії" };
const PAGE = 20;
const SHOW = { new: "Нові для мене", save: "Збережені", skip: "Приховані" } as const;

export default async function Jobs({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; answers?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) {
    return <><h1>Вакансії</h1><div className="card"><p>Щоб підібрати вакансії, потрібне резюме і хоча б кілька підтверджених фактів.</p><Link className="btn" href="/app">Продовжити</Link></div></>;
  }
  const show = sp.show && sp.show in SHOW ? (sp.show as keyof typeof SHOW) : "new";
  const q = normalise(sp.q ?? "").trim(), answers = sp.answers === "1";
  const { items, decisions } = await rankedFor(p, show === "new");
  const rows = items.filter(({ job }) => {
    const d = decisions.get(job.id)?.decision;
    // "Подаюсь" pressed in the bot is a saved vacancy too, until the application is sent.
    return (show === "new" ? !d : show === "save" ? d === "save" || d === "apply" : d === show) && (!q || normalise(`${job.title} ${job.company}`).includes(q)) && (!answers || /high/i.test(job.signals?.responseActivity ?? ""));
  });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, Math.trunc(Number(sp.page)) || 1));
  const href = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: sp.q, show: sp.show, answers: sp.answers, page: String(page), ...o })) if (v && !(k === "page" && v === "1")) u.set(k, v);
    return `/app/jobs${u.size ? `?${u}` : ""}`;
  };
  return (
    <>
      <h1>Вакансії під тебе</h1>
      <p className="muted">Спершу ті, де найкращий збіг і де рекрутер відповідає. Вибір «Не те» вчить добірку.</p>
      <form className="filters" action="/app/jobs">
        <input type="search" name="q" defaultValue={sp.q} placeholder="Посада або компанія" aria-label="Пошук за посадою або компанією" />
        <select name="show" defaultValue={show} aria-label="Які вакансії показати">{Object.entries(SHOW).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <label className="inline"><input type="checkbox" name="answers" value="1" defaultChecked={answers} />Рекрутер відповідає</label>
        <button className="btn ghost" type="submit">Показати</button>
      </form>
      <p className="muted small">{rows.length} {plural(rows.length, "вакансія", "вакансії", "вакансій")}</p>
      {rows.slice((page - 1) * PAGE, page * PAGE).map((x) => <JobCard key={x.job.id} item={x} decision={decisions.get(x.job.id)?.decision} back={href({})} />)}
      {!rows.length && (
        <div className="card">
          <p>{q || answers ? "За цими фільтрами нічого немає." : show === "new" ? "Нових вакансій під твої умови зараз немає." : "Тут поки порожньо."}</p>
          <p className="muted">{q || answers ? <Link href="/app/jobs">Прибрати фільтри</Link> : <>Посади, формат і рівень можна змінити <Link href="/app/profile">у профілі</Link>.</>}</p>
        </div>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Сторінки">
          {page > 1 ? <Link href={href({ page: String(page - 1) })}>Попередня</Link> : <span />}
          <span className="muted">{page} з {pages}</span>
          {page < pages ? <Link href={href({ page: String(page + 1) })}>Наступна</Link> : <span />}
        </nav>
      )}
    </>
  );
}
