import { PAY_URL, PLANS, accessUntil, createOrder } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { wfpConfig } from "@/lib/pay";

export const dynamic = "force-dynamic";

export default async function Billing({ searchParams }: { searchParams: Promise<{ plan?: string; done?: string }> }) {
  const user = await requireUser();
  const { plan, done } = await searchParams;
  const cfg = wfpConfig();
  const until = await accessUntil(sql, user.id);

  // Step 2: an order for the chosen plan, auto-submitted to WayForPay.
  if (cfg && plan && plan in PLANS) {
    const fields = await createOrder(sql, cfg, user.id, plan as keyof typeof PLANS);
    return (
      <>
        <p>Переходимо до оплати…</p>
        <form id="wfp" method="post" action={PAY_URL} acceptCharset="utf-8">
          {Object.entries(fields).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}${i}`} type="hidden" name={k} value={x} />))}
          <button className="btn" type="submit">Оплатити</button>
        </form>
        <script dangerouslySetInnerHTML={{ __html: "document.getElementById('wfp').submit()" }} />
      </>
    );
  }

  return (
    <>
      <h1>Оплата</h1>
      {done && <p className="notice ok">Дякуємо! Якщо оплата пройшла, доступ оновиться за хвилину.</p>}
      {until && until > new Date() && <p className="notice ok">Доступ оплачено до {until.toLocaleDateString("uk-UA")}.</p>}
      <p className="muted">Діагностика безкоштовна завжди. Щоденні вакансії в Telegram і тексти відгуків безкоштовні перші 14 днів.</p>
      {Object.entries(PLANS).map(([k, p]) => (
        <div key={k} className="card">
          <h2 style={{ marginTop: 0 }}>{p.name}</h2>
          <p><b>₴{p.uah}</b> разово, без автосписань.</p>
          {cfg ? <a className="btn" href={`/app/billing?plan=${k}`}>Оплатити</a> : <p className="muted">Оплата ще не підключена.</p>}
        </div>
      ))}
    </>
  );
}
