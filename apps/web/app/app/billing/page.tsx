import type { Metadata } from "next";
import { PAY_URL, PLANS, TRIAL_DAYS, accessUntil, createOrder, hasAccess, listOrders } from "@air/db";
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
  if (cfg && plan && Object.hasOwn(PLANS, plan)) {
    const fields = await createOrder(sql, cfg, user.id, plan as keyof typeof PLANS);
    return (
      <div className="narrow">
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
    <>
      <h1>Тарифи й оплата</h1>
      {need && !access && <p className="notice warn">Безкоштовний період закінчився. Щоб складати відгуки й отримувати щоденні добірки, обери тариф.</p>}
      {done && <p className="notice ok" role="status">{paid ? "Дякуємо, оплату отримано." : "Дякуємо! Щойно банк підтвердить оплату, доступ оновиться. Зазвичай це до хвилини."}</p>}
      {paid && <p className="notice ok">Доступ відкрито до {fullDay(until)}.</p>}
      <p className="muted">Звіт, вакансії і трекер безкоштовні завжди. Щоденні добірки в Telegram і тексти відгуків безкоштовні перші {TRIAL_DAYS} днів{process.env.PAYWALL === "1" ? "" : ", а поки триває тестування, для всіх"}.</p>
      <div className="cols">
        {Object.entries(PLANS).map(([k, p]) => (
          <section key={k} className="card">
            <h2>{p.name}</h2>
            <p className="price">₴{p.uah}</p>
            <p className="muted">Разова оплата за {p.days} днів, без автоматичних списань.</p>
            {cfg ? <a className="btn" href={`/app/billing?plan=${k}`}>Оплатити</a> : <p className="muted">Оплату ще не підключено.</p>}
          </section>
        ))}
      </div>
      {shown.length > 0 && (
        <section className="card scroll">
          <h2>Історія</h2>
          <table>
            <thead><tr><th>Дата</th><th>Тариф</th><th>Сума</th><th>Стан</th><th>Доступ до</th></tr></thead>
            <tbody>{shown.map((o) => <tr key={o.id}><td>{fullDay(o.createdAt)}</td><td>{PLANS[o.plan as keyof typeof PLANS]?.name ?? "Подарований доступ"}</td><td className="num">₴{o.amount}</td><td>{o.amount ? ORDER_STATUS[o.status] : "надано"}</td><td>{o.accessUntil ? fullDay(o.accessUntil) : ""}</td></tr>)}</tbody>
          </table>
        </section>
      )}
    </>
  );
}
