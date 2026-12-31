import Link from "next/link";
import { type RefundReason, listOrders, overview, planTitle, refundRequests, seller } from "@air/db";
import { Submit } from "@/components/client";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { offer, wfpConfig } from "@/lib/pay";
import { ORDER_STATUS, ago, day, dayTime, fullDay, uah } from "@/lib/ui";
import { refund } from "../actions";

export const metadata = { title: "Оплати" };
const WHY: Record<RefundReason, string> = { first_14_days: "протягом 14 днів", found_job: "роботу знайдено раніше", charged_after_stop: "списано після вимкнення", other: "інше" };
const SUB: Record<string, string> = { active: "продовжується", stopping: "вимикаємо", stopped: "вимкнено" };

export default async function Payments({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  await requireAdmin();
  const { done, error } = await searchParams;
  const [o, orders, refunds, subs] = await Promise.all([overview(sql), listOrders(sql), refundRequests(sql, { open: true }),
    sql<{ id: string; user_id: string; email: string; status: string; next_charge_at: Date | null; failed_at: Date | null }[]>`select s.id, s.user_id, u.email, s.status, s.next_charge_at, s.failed_at from subscriptions s join auth.users u on u.id = s.user_id where s.status in ('active','stopping') order by s.next_charge_at nulls last limit 200`]);
  const who = (r: { userId: string | null; email: string | null }) => (r.userId && r.email ? <Link href={`/admin/users/${r.userId}`}>{r.email}</Link> : <span className="muted">акаунт видалено</span>);
  return (
    <div className="page">
      <Flash text={error ? `WayForPay не повернув гроші: ${error}` : done === "refund" && "Гроші повернуто, людина отримає листа"} bad={!!error} />
      <div className="head"><div><h1>{uah(o.revenue30d)} за 30 днів</h1><p className="muted">{o.paying ? `Платять зараз: ${o.paying}, з продовженням ${subs.filter((s) => s.status === "active").length}.` : "Платних людей зараз немає."}</p></div></div>
      {!wfpConfig() ? <p className="notice">WayForPay ще не підключено: потрібні WFP_ACCOUNT і WFP_SECRET у файлі .env.</p> : !seller() ? <p className="notice">Продаж вимкнено, поки у .env немає реквізитів: SELLER_NAME, SELLER_CODE, SELLER_ADDRESS і SUPPORT_EMAIL.</p>
        : !offer().renews && <p className="notice">Місяць продається одним платежем. Щоб підписка продовжувалася сама, додай WFP_PASSWORD.</p>}

      {refunds.length > 0 && <section className="part" style={{ marginTop: 0 }}><h2>Чекають на повернення</h2>{refunds.map((r) => (
        <div key={r.id} className="todo"><div><h3>{uah(r.amount)} із {uah(r.paid)}, {WHY[r.reason]}</h3><p className="muted">{who(r)}, {planTitle(r.plan).toLowerCase()}, запит {ago(r.at)}. Номер {r.orderId}</p></div>
          <form action={refund}><input type="hidden" name="request" value={r.id} /><Submit className="btn sm" busy="Повертаємо…">Повернути {uah(r.amount)}</Submit></form></div>))}</section>}

      {subs.length > 0 && <section className="part"><h2>Підписки</h2><div className="table"><table><thead><tr><th>Людина</th><th>Стан</th><th>Наступне списання</th></tr></thead>
        <tbody>{subs.map((s) => <tr key={s.id}><td>{who({ userId: s.user_id, email: s.email })}</td><td><span className={`tag ${s.failed_at ? "bad" : ""}`}>{s.failed_at ? "банк відхилив" : SUB[s.status]}</span></td><td>{day(s.next_charge_at)}</td></tr>)}</tbody></table></div></section>}

      {orders.length ? (
        <section className="part"><h2>Усі оплати</h2><div className="table"><table>
          <thead><tr><th>Коли</th><th>Людина</th><th className="opt">Строк</th><th>Сума</th><th>Стан</th><th className="opt">Доступ до</th></tr></thead>
          <tbody>{orders.map((r) => (
            <tr key={r.id}><td className="nowrap">{dayTime(r.createdAt)}</td><td>{who(r)}</td><td className="opt">{planTitle(r.plan)}</td><td className="nowrap">{r.amount ? uah(r.amount) : ""}</td>
              <td><span className={`tag ${r.amount && r.status === "approved" ? "ok" : r.status === "declined" ? "bad" : ""}`}>{r.amount ? ORDER_STATUS[r.status] : "подаровано"}</span></td><td className="opt">{r.accessUntil ? fullDay(r.accessUntil) : ""}</td></tr>
          ))}</tbody>
        </table></div></section>
      ) : <div className="blank"><h2>Оплат ще не було</h2><p>Подарувати доступ можна на сторінці людини.</p><Link className="btn ghost" href="/admin/users">До людей</Link></div>}
    </div>
  );
}
