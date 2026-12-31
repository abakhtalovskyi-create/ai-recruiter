import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount, listApplications, listCvs, listOrders, loadProfile } from "@air/db";
import { Submit } from "@/components/client";
import { Icon } from "@/components/icons";
import { ResetLink } from "@/components/reset-link";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { APP_STATUS, CV_STATUS, ORDER_STATUS, SENIORITY, WORKPLACE, ago, day, dayTime, fullDay, uah } from "@/lib/ui";
import { block, gift, removeUser } from "../../actions";

const DONE = { gift: "Доступ надано.", blocked: "Доступ закрито, усі сеанси завершено.", unblocked: "Доступ відкрито." };

export default async function UserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string; error?: string }> }) {
  const me = await requireAdmin();
  const { done, error } = await searchParams;
  const u = await getAccount(sql, (await params).id);
  if (!u) notFound();
  const [p, cvs, apps, orders] = await Promise.all([loadProfile(sql, u.id), listCvs(sql, { userId: u.id }), listApplications(sql, u.id), listOrders(sql, { userId: u.id })]);
  const field = <input type="hidden" name="user" value={u.id} />;
  const ok = p?.facts.filter((f) => f.confirmed).length ?? 0, step = apps.length ? "Подається. Подивись, чи відповідають." : ok ? "Факти підтверджено. Далі скласти перший відгук." : p?.facts.length ? "Резюме прочитано, але факти не перевірено." : cvs.length ? "Резюме ще не прочитано." : "Немає резюме. З нього все починається.";
  return (
    <article>
      <Flash text={error ? "Пошта не збігається, нічого не видалено" : !!done && DONE[done as keyof typeof DONE]} bad={!!error} />
      <div className="act"><Link className="btn quiet sm icon only-phone" href="/admin/users" aria-label="До списку"><Icon name="back" /></Link><a className="btn sm" href={`mailto:${u.email}`}>Написати лист</a><span className="sp" />{cvs[0] && <Link className="btn ghost sm" href={`/admin/cv/${cvs[0].id}`}>Відкрити резюме</Link>}</div>
      <h1 className="vh1">{u.email}</h1>
      <p className="muted" style={{ marginTop: 8 }}>З нами з {fullDay(u.createdAt)}, заходили {ago(u.lastSeenAt)}{u.isAdmin && ", адміністратор"}{u.blockedAt && `, доступ закрито ${fullDay(u.blockedAt)}`}</p>
      <section className="verdict-big" style={{ marginBottom: 0 }}><h2 style={{ margin: 0 }}>{step}</h2></section>

      {p?.facts.length ? (
        <section className="part"><h2>Що шукає</h2><table className="asks"><tbody>
          <tr><td>Хто</td><td>{p.headline}{p.seniority && `, ${SENIORITY[p.seniority]}`}</td></tr>
          <tr><td>Посади</td><td>{p.targetRoles.join(", ") || "не вказано"}</td></tr>
          <tr><td>Формат</td><td>{p.workplaces.map((w) => WORKPLACE[w]).join(", ") || "не вказано"}</td></tr>
          <tr><td>Факти</td><td>підтверджено {ok} з {p.facts.length}, навичок {p.skills.length}</td></tr>
        </tbody></table></section>
      ) : null}
      {apps.length > 0 && <section className="part table"><h2>Заявки</h2><table><tbody>{apps.map((a) => <tr key={a.id}><td>{a.title}, {a.company}</td><td className="nowrap">{day(a.submittedAt)}</td><td><span className="tag">{APP_STATUS[a.status]}</span></td></tr>)}</tbody></table></section>}
      {cvs.length > 0 && <section className="part table"><h2>Резюме</h2><table><tbody>{cvs.map((c) => <tr key={c.id}><td><Link href={`/admin/cv/${c.id}`}>{c.fileName}</Link></td><td className="nowrap">{dayTime(c.createdAt)}</td><td><span className={`tag ${c.status === "failed" ? "bad" : ""}`}>{CV_STATUS[c.status]}</span></td></tr>)}</tbody></table></section>}
      {orders.length > 0 && <section className="part table"><h2>Оплати</h2><table><tbody>{orders.map((o) => <tr key={o.id}><td>{fullDay(o.createdAt)}</td><td className="nowrap">{o.amount ? uah(o.amount) : ""}</td><td>{o.amount ? ORDER_STATUS[o.status] : "подаровано"}</td><td>{o.accessUntil && `до ${fullDay(o.accessUntil)}`}</td></tr>)}</tbody></table></section>}

      <section className="part"><h2>Допомогти</h2><div className="lines">
        <div className="line"><span><b>Подарувати доступ</b><p className="muted">Додається до того, що вже є.</p></span><form action={gift} className="row">{field}<input id="days" name="days" type="number" min={1} max={365} defaultValue={30} required aria-label="Скільки днів" style={{ width: 86, minHeight: 40 }} /><span>днів</span><Submit className="btn ghost sm">Надати</Submit></form></div>
        {(!u.isAdmin || u.id === me.id) && <div className="line"><span><b>Новий пароль</b><p className="muted">Одноразове посилання, діє добу.</p></span><ResetLink user={u.id} /></div>}
        {!u.isAdmin && <div className="line"><span><b>{u.blockedAt ? "Доступ закрито" : "Закрити доступ"}</b><p className="muted">{u.blockedAt ? "Людина не може увійти." : "Усі сеанси завершаться одразу, дані залишаться."}</p></span><form action={block}>{field}<input type="hidden" name="on" value={u.blockedAt ? "0" : "1"} /><Submit className="btn ghost sm">{u.blockedAt ? "Відкрити доступ" : "Закрити доступ"}</Submit></form></div>}
      </div>
      {!u.isAdmin && (
        <details style={{ marginTop: 18 }}>
          <summary>Видалити людину і всі її дані</summary>
          <form action={removeUser} style={{ maxWidth: 420 }}>{field}<label htmlFor="confirm">Введи пошту людини, щоб підтвердити</label><input id="confirm" name="confirm" type="text" autoComplete="off" required /><div style={{ marginTop: 12 }}><Submit className="btn danger">Видалити назавжди</Submit></div></form>
        </details>
      )}</section>
    </article>
  );
}
