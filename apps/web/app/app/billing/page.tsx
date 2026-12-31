import type { Metadata } from "next";
import { REFUND_DAYS, listOrders, mailOn, planTitle, refundRequests, refundable, seller } from "@air/db";
import { AfterBank, PlanCards, RefundButton, Renewal } from "@/components/pay";
import { Contact, Included } from "@/components/offer";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { myAccess, offer, paidUntil, payInfo } from "@/lib/pay";
import { ORDER_STATUS, day, longDay, uah } from "@/lib/ui";

export const metadata: Metadata = { title: "Підписка" };

export default async function Billing({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const user = await requireUser(), { order } = await searchParams, o = offer();
  const [a, info, orders, asked] = await Promise.all([myAccess(user.id), payInfo(user.id), listOrders(sql, { userId: user.id }), refundRequests(sql, { userId: user.id })]);
  const [back] = order ? await sql`select id, status, job_id from orders where id = ${order} and user_id = ${user.id}` : [];
  const shown = orders.filter((x) => x.status !== "created" && x.status !== "expired"), paid = shown.filter((x) => x.amount && x.paidAt), open = asked.filter((r) => !r.doneAt);
  const firstId = [...paid].sort((x, y) => +x.paidAt! - +y.paidAt!)[0]?.id, last = paid.find((x) => x.status === "approved");
  const canReturn = last && !open.some((r) => r.orderId === last.id) ? refundable({ ...last, first: last.id === firstId }) : null;
  const renewing = a.sub?.status === "active" || a.sub?.status === "stopping", until = paidUntil(a);
  const title = a.plan === "paid" ? (renewing ? "Підписка" : `Доступ до ${until}`) : a.plan === "beta" ? "Зараз усе відкрито" : a.freeLeft ? "Обери, на скільки" : "Продовжимо?";
  return (
    <div className="page slim">
      <div className="head"><div><h1>{title}</h1><p className="muted">{a.plan === "beta" ? "Поки триває тестування, відгуки не обмежені й безкоштовні. Коли це зміниться, напишемо заздалегідь." : a.plan === "paid" ? (renewing ? "Дякуємо, що ти з нами." : "Далі нічого не спишеться.")
        : a.freeLeft ? `Ще ${a.freeLeft} з 3 безкоштовних відгуків попереду, тож можна не поспішати. В обох варіантах усе однакове, відрізняється лише строк.` : "Безкоштовні відгуки використано. В обох варіантах усе однакове, відрізняється лише строк."}</p></div></div>
      {back && <AfterBank order={back.id as string} status={back.status as string} jobId={back.job_id as string | null} until={until ?? null} mail={mailOn()} />}
      {open.map((r) => <p key={r.id} className="notice" role="status">{r.reason === "charged_after_stop" ? `Банк списав ${uah(r.amount)} після вимкнення. Повертаємо, робити нічого не треба.` : `Запит на повернення ${uah(r.amount)} прийнято ${day(r.at)}. Надішлемо гроші протягом трьох робочих днів.`}</p>)}
      {a.sub && (renewing || a.plan === "paid") && <Renewal status={a.sub.status as "active" | "stopping" | "stopped"} next={a.sub.nextChargeAt && longDay(a.sub.nextChargeAt)} until={until ?? null} card={a.sub.card} failed={!!a.sub.failedAt} renews={o.renews} />}
      {info && !renewing && a.plan !== "beta" && !(a.plan === "paid" && a.sub?.status === "stopped") && <PlanCards info={info} more={a.plan === "paid"} />}
      {!info && a.plan !== "beta" && <p className="notice">Оплату ще не підключено.</p>}

      <section className="part"><h2>{a.plan === "paid" ? "Що входить" : "Що додає підписка"}</h2><Included bot={o.bot} /><p className="muted" style={{ marginTop: 14 }}>Звіт, усі вакансії, перевірка роботодавця і трекер заявок безкоштовні без строку.</p></section>

      {shown.length > 0 && (
        <section className="part"><h2>Оплати</h2><div className="lines">{shown.map((x) => (
          <details key={x.id} className="receipt"><summary><span><b>{longDay(x.paidAt ?? x.createdAt)}</b><span className="muted">{planTitle(x.plan)}</span></span><span className="r"><b>{x.amount ? uah(x.amount) : ""}</b><span className="muted">{x.amount ? ORDER_STATUS[x.status] : "надано"}</span></span></summary>
            <p className="muted small">Номер {x.id}{x.accessUntil && x.status === "approved" && `. Доступ до ${x.id === last?.id && until ? until : longDay(x.accessUntil)}`}{seller() && `. Продавець: ${seller()!.name}, ${seller()!.code}`}.</p></details>
        ))}</div>
          {canReturn && last && <p style={{ marginTop: 16 }}><RefundButton order={last.id} amount={uah(canReturn.amount)} full={canReturn.reason === "first_14_days"} />{canReturn.reason === "first_14_days" && <span className="muted small"> повна сума, до {longDay(new Date(+last.paidAt! + REFUND_DAYS * 86_400_000))}</span>}</p>}
        </section>
      )}
      <Contact />
    </div>
  );
}
