import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount, listApplications, listCvs, listOrders, loadProfile } from "@air/db";
import { Submit } from "@/components/client";
import { ResetLink } from "@/components/reset-link";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { APP_STATUS, CV_STATUS, ORDER_STATUS, SENIORITY, WORKPLACE, ago, day, dayTime, fullDay } from "@/lib/ui";
import { block, gift, removeUser } from "../../actions";

const DONE = { gift: "Доступ надано.", blocked: "Доступ закрито, усі сеанси завершено.", unblocked: "Доступ відкрито." };

export default async function UserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string; error?: string }> }) {
  const me = await requireAdmin();
  const { done, error } = await searchParams;
  const u = await getAccount(sql, (await params).id);
  if (!u) notFound();
  const [p, cvs, apps, orders] = await Promise.all([loadProfile(sql, u.id), listCvs(sql, { userId: u.id }), listApplications(sql, u.id), listOrders(sql, { userId: u.id })]);
  const field = <input type="hidden" name="user" value={u.id} />;
  return (
    <>
      <p><Link href="/admin/users">Усі користувачі</Link></p>
      <h1>{u.email}</h1>
      <p className="muted">З нами з {fullDay(u.createdAt)}, останній вхід {ago(u.lastSeenAt)}{u.isAdmin && ", адміністратор"}{u.blockedAt && `, доступ закрито ${fullDay(u.blockedAt)}`}</p>
      {done && done in DONE && <p className="notice ok" role="status">{DONE[done as keyof typeof DONE]}</p>}
      {error && <p className="notice error" role="alert">Пошта не збігається, нічого не видалено.</p>}
      <section className="card">
        <h2>Профіль</h2>
        {p?.facts.length ? (
          <>
            <p>{p.headline}. {p.seniority && `${SENIORITY[p.seniority]}. `}Шукає: {p.targetRoles.join(", ") || "не вказано"}. {p.workplaces.map((w) => WORKPLACE[w]).join(", ")}.</p>
            <p className="muted">Фактів {p.facts.length}, підтверджено {p.facts.filter((f) => f.confirmed).length}. Навичок {p.skills.length}.</p>
          </>
        ) : <p className="muted">Резюме ще не розібрано.</p>}
      </section>
      {cvs.length > 0 && <section className="card scroll"><h2>Резюме</h2><table><tbody>{cvs.map((c) => <tr key={c.id}><td><Link href={`/admin/cv/${c.id}`}>{c.fileName}</Link></td><td>{dayTime(c.createdAt)}</td><td>{CV_STATUS[c.status]}</td></tr>)}</tbody></table></section>}
      {apps.length > 0 && <section className="card scroll"><h2>Заявки</h2><table><tbody>{apps.map((a) => <tr key={a.id}><td>{a.title}, {a.company}</td><td>{day(a.submittedAt)}</td><td>{APP_STATUS[a.status]}</td></tr>)}</tbody></table></section>}
      {orders.length > 0 && <section className="card scroll"><h2>Оплати</h2><table><tbody>{orders.map((o) => <tr key={o.id}><td>{fullDay(o.createdAt)}</td><td className="num">₴{o.amount}</td><td>{o.amount ? ORDER_STATUS[o.status] : "подаровано"}</td><td>{o.accessUntil && `до ${fullDay(o.accessUntil)}`}</td></tr>)}</tbody></table></section>}
      <div className="cols">
        <section className="card"><h2>Подарувати доступ</h2><form action={gift}>{field}<label htmlFor="days" style={{ marginTop: 0 }}>Скільки днів</label><input id="days" name="days" type="number" min={1} max={365} defaultValue={30} required /><Submit className="btn ghost">Надати</Submit></form></section>
        {(!u.isAdmin || u.id === me.id) && <section className="card"><h2>Новий пароль</h2><ResetLink user={u.id} /></section>}
      </div>
      {!u.isAdmin && (
        <section className="card">
          <h2>Закрити або видалити</h2>
          <form action={block}>{field}<input type="hidden" name="on" value={u.blockedAt ? "0" : "1"} /><Submit className="btn ghost">{u.blockedAt ? "Відкрити доступ" : "Закрити доступ"}</Submit></form>
          <details style={{ marginTop: 14 }}>
            <summary>Видалити користувача і всі його дані</summary>
            <form action={removeUser}>{field}<label htmlFor="confirm">Введи пошту користувача, щоб підтвердити</label><input id="confirm" name="confirm" type="text" autoComplete="off" required /><Submit className="btn danger">Видалити назавжди</Submit></form>
          </details>
        </section>
      )}
    </>
  );
}
