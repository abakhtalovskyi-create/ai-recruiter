import Link from "next/link";
import { PAGE, listUsers } from "@air/db";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ago, fullDay } from "@/lib/ui";

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; done?: string }> }) {
  await requireAdmin();
  const { q = "", page: pg, done } = await searchParams;
  const page = Math.max(1, Math.trunc(Number(pg)) || 1);
  const { rows, total } = await listUsers(sql, { q, page });
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (n: number) => `/admin/users?${new URLSearchParams({ ...(q && { q }), page: String(n) })}`;
  return (
    <>
      <h1>Користувачі</h1>
      {done === "deleted" && <p className="notice ok" role="status">Користувача і всі його дані видалено.</p>}
      <form className="row" action="/admin/users" style={{ marginBottom: 16 }}>
        <input type="search" name="q" defaultValue={q} placeholder="Пошта або посада" aria-label="Пошук користувача" style={{ maxWidth: 340 }} />
        <button className="btn ghost">Знайти</button><span className="muted">Усього {total}</span>
      </form>
      <div className="card scroll">
        <table>
          <thead><tr><th>Користувач</th><th>З нами з</th><th>Заходив</th><th>Факти</th><th>Заявки</th><th>Telegram</th><th>Доступ до</th></tr></thead>
          <tbody>{rows.map((u) => (
            <tr key={u.id}>
              <td><Link href={`/admin/users/${u.id}`}>{u.email}</Link>{u.isAdmin && <> <span className="tag accent">адмін</span></>}{u.blocked && <> <span className="tag bad">закрито</span></>}<br /><span className="muted small">{u.headline ?? "без резюме"}</span></td>
              <td className="num">{fullDay(u.createdAt)}</td><td>{ago(u.lastSeenAt)}</td><td className="num">{u.confirmed} з {u.facts}</td><td className="num">{u.applications}</td><td>{u.telegram ? "так" : "ні"}</td>
              <td className="num">{u.accessUntil ? fullDay(u.accessUntil) : ""}</td>
            </tr>
          ))}</tbody>
        </table>
        {!rows.length && <p className="muted">Нікого не знайшли.</p>}
      </div>
      {pages > 1 && <nav className="pager" aria-label="Сторінки">{page > 1 ? <Link href={href(page - 1)}>Попередня</Link> : <span />}<span className="muted">{page} з {pages}</span>{page < pages ? <Link href={href(page + 1)}>Наступна</Link> : <span />}</nav>}
    </>
  );
}
