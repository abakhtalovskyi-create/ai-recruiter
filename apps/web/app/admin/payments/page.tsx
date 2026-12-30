import Link from "next/link";
import { PLANS, listOrders, overview } from "@air/db";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { wfpConfig } from "@/lib/pay";
import { ORDER_STATUS, dayTime, fullDay } from "@/lib/ui";

export const metadata = { title: "Оплати" };

export default async function Payments() {
  await requireAdmin();
  const [o, orders] = await Promise.all([overview(sql), listOrders(sql)]);
  return (
    <div className="page">
      <div className="head"><div><h1>₴{String(o.revenue30d).replace(/\B(?=(\d{3})+$)/g, " ")} за 30 днів</h1><p className="muted">{o.paying ? `Платять зараз: ${o.paying}.` : "Платних людей зараз немає."}</p></div></div>
      {!wfpConfig() && <p className="notice">WayForPay ще не підключено: потрібні WFP_ACCOUNT і WFP_SECRET у файлі .env.</p>}
      {orders.length ? (
        <div className="table"><table>
          <thead><tr><th>Коли</th><th>Людина</th><th className="opt">Тариф</th><th>Сума</th><th>Стан</th><th className="opt">Доступ до</th></tr></thead>
          <tbody>{orders.map((r) => (
            <tr key={r.id}><td className="nowrap">{dayTime(r.createdAt)}</td><td><Link href={`/admin/users/${r.userId}`}>{r.email}</Link></td><td className="opt">{PLANS[r.plan as keyof typeof PLANS]?.name ?? "Подарований доступ"}</td><td>{r.amount ? `₴${r.amount}` : ""}</td>
              <td><span className={`tag ${r.amount && r.status === "approved" ? "ok" : r.status === "declined" ? "bad" : ""}`}>{r.amount ? ORDER_STATUS[r.status] : "подаровано"}</span></td><td className="opt">{r.accessUntil ? fullDay(r.accessUntil) : ""}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <div className="blank"><h2>Оплат ще не було</h2><p>Подарувати доступ можна на сторінці людини.</p><Link className="btn ghost" href="/admin/users">До людей</Link></div>}
    </div>
  );
}
