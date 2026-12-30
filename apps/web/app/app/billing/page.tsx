import type { Metadata } from "next";
import { ON_SALE, PAY_URL, PLANS, type Plan, TRIAL_DAYS, accessUntil, createOrder, hasAccess, listOrders } from "@air/db";
import { AutoSubmitForm } from "@/components/client";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { wfpConfig } from "@/lib/pay";
import { ORDER_STATUS, fullDay } from "@/lib/ui";

export const metadata: Metadata = { title: "Оплата" };

export default async function Billing({ searchParams }: { searchParams: Promise<{ plan?: string; done?: string; need?: string }> }) {
  const user = await requireUser();
  const { plan, done, need } = await searchParams;
  const cfg = wfpConfig();

  // Step 2: an order for the chosen plan, handed over to WayForPay.
  if (cfg && plan && ON_SALE.includes(plan as Plan)) {
    const fields = await createOrder(sql, cfg, user.id, plan as Plan);
    return (
      <div className="page slim">
        <h1>Переходимо до оплати…</h1>
        <AutoSubmitForm action={PAY_URL}>
          {Object.entries(fields).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}${i}`} type="hidden" name={k} value={x} />))}
          <p className="muted">Якщо сторінка не відкрилася сама, натисни кнопку.</p>
          <button className="btn" type="submit">До оплати</button>
        </AutoSubmitForm>
      </div>
    );
  }

  const [until, access, orders] = await Promise.all([accessUntil(sql, user.id), hasAccess(sql, user.id), listOrders(sql, { userId: user.id })]);
  const paid = until && until > new Date();
  const shown = orders.filter((o) => o.status !== "created");
  return (
    <div className="page slim">
      <div className="head"><div><h1>Оплата</h1><p className="muted">Звіт, вакансії і трекер безкоштовні завжди. Тексти відгуків і добірка в Telegram безкоштовні перші {TRIAL_DAYS} днів{process.env.PAYWALL === "1" ? "" : ", а поки триває тестування, для всіх"}.</p></div></div>
      {need && !access && <p className="notice">Безкоштовний період закінчився. Щоб складати відгуки й отримувати щоденні добірки, продовж доступ нижче.</p>}
      {done && <p className="notice ok" role="status">{paid ? "Дякуємо, оплату отримано." : "Дякуємо! Щойно банк підтвердить оплату, доступ оновиться. Зазвичай це до хвилини."}</p>}
      {paid && <p className="notice ok">Доступ відкрито до {fullDay(until)}.</p>}
      <div className="lines">{ON_SALE.map((k) => [k, PLANS[k]] as const).map(([k, p]) => (
        <section key={k} className="line"><b style={{ font: "800 38px/1 var(--display)", letterSpacing: "-.03em", flex: "0 0 150px" }}>₴{p.uah}</b><span style={{ flex: 1 }}><b>{p.name}</b><p className="muted">Тексти відгуків під кожну вакансію і добірка в Telegram щоранку. Разова оплата за {p.days} днів, без автоматичних списань.</p></span>
          {cfg ? <a className="btn sm" href={`/app/billing?plan=${k}`}>Оплатити</a> : <span className="muted small">Оплату ще не підключено</span>}</section>
      ))}</div>
      {shown.length > 0 && (
        <section className="part table">
          <h2>Історія</h2>
          <table>
            <thead><tr><th>Дата</th><th>Тариф</th><th>Сума</th><th>Стан</th><th>Доступ до</th></tr></thead>
            <tbody>{shown.map((o) => <tr key={o.id}><td>{fullDay(o.createdAt)}</td><td>{PLANS[o.plan as keyof typeof PLANS]?.name ?? "Подарований доступ"}</td><td>₴{o.amount}</td><td>{o.amount ? ORDER_STATUS[o.status] : "надано"}</td><td>{o.accessUntil ? fullDay(o.accessUntil) : ""}</td></tr>)}</tbody>
          </table>
        </section>
      )}
    </div>
  );
}
