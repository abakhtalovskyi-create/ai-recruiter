import Link from "next/link";
import { PLANS, listOrders, overview } from "@air/db";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { wfpConfig } from "@/lib/pay";
import { ORDER_STATUS, dayTime, fullDay } from "@/lib/ui";

export default async function Payments() {
  await requireAdmin();
  const [o, orders] = await Promise.all([overview(sql), listOrders(sql)]);
  return (
    <>
      <h1>Оплати</h1>
      {!wfpConfig() && <p className="notice warn">WayForPay ще не підключено: потрібні WFP_ACCOUNT і WFP_SECRET у файлі .env.</p>}
      <div className="stats"><div><b>₴{o.revenue30d}</b><span>за 30 днів</span></div><div><b>{o.paying}</b><span>платних користувачів зараз</span></div></div>
      <div className="card scroll">
        {orders.length ? (
          <table>
            <thead><tr><th>Коли</th><th>Користувач</th><th>Тариф</th><th>Сума</th><th>Стан</th><th>Доступ до</th></tr></thead>
            <tbody>{orders.map((r) => (
              <tr key={r.id}><td className="num">{dayTime(r.createdAt)}</td><td><Link href={`/admin/users/${r.userId}`}>{r.email}</Link></td><td>{PLANS[r.plan as keyof typeof PLANS]?.name ?? "Подарований доступ"}</td><td className="num">₴{r.amount}</td>
                <td><span className={`tag ${r.status === "approved" ? "ok" : r.status === "declined" ? "bad" : ""}`}>{r.amount ? ORDER_STATUS[r.status] : "подаровано"}</span></td><td className="num">{r.accessUntil ? fullDay(r.accessUntil) : ""}</td></tr>
            ))}</tbody>
          </table>
        ) : <p className="muted">Оплат ще не було.</p>}
      </div>
    </>
  );
}
