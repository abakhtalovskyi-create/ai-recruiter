import type { Metadata } from "next";
import { money } from "@air/core";
import { REFUND_DAYS, listOrders, mailOn, planTitle, refundRequests, refundable, renewsIn, seller } from "@air/db";
import { AfterBank, PlanCards, RefundButton, Renewal } from "@/components/pay";
import { Contact, Included } from "@/components/offer";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { myAccess, offer, paidUntil, payConfig, payInfo } from "@/lib/pay";
import { ORDER_STATUS, day, longDay } from "@/lib/ui";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Subscription") });

export default async function Billing({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const t = await getT();
  const user = await requireUser(), { order } = await searchParams, o = await offer();
  const [a, info, orders, asked] = await Promise.all([myAccess(user.id), payInfo(user.id), listOrders(sql, { userId: user.id }), refundRequests(sql, { userId: user.id })]);
  const [back] = order ? await sql`select id, status, job_id from orders where id = ${order} and user_id = ${user.id}` : [];
  const shown = orders.filter((x) => x.status !== "created" && x.status !== "expired"), paid = shown.filter((x) => x.amount && x.paidAt), open = asked.filter((r) => !r.doneAt);
  const firstId = [...paid].sort((x, y) => +x.paidAt! - +y.paidAt!)[0]?.id, last = paid.find((x) => x.status === "approved");
  const canReturn = last && !open.some((r) => r.orderId === last.id) ? refundable({ ...last, first: last.id === firstId }) : null;
  const renewing = a.sub?.status === "active" || a.sub?.status === "stopping", until = paidUntil(t, a);
  const title = a.plan === "paid" ? (renewing ? t("Subscription") : t("Access until {until}##title", { until })) : a.plan === "beta" ? t("Everything is open right now") : a.freeLeft ? t("Choose for how long") : t("Shall we go on?");
  return (
    <div className="page slim">
      <div className="head"><div><h1>{title}</h1><p className="muted">{a.plan === "beta" ? t("While we are testing, letters are unlimited and free. We’ll write to you in advance when that changes.") : a.plan === "paid" ? (renewing ? t("Thank you for being with us.") : t("Nothing will be charged after that."))
        : a.freeLeft ? t("{freeLeft} of 3 free letters are still ahead, so there’s no hurry. Both options include the same things, only the length differs.", { freeLeft: a.freeLeft }) : t("The free letters are used up. Both options include the same things, only the length differs.")}</p></div></div>
      {back && <AfterBank order={back.id as string} status={back.status as string} jobId={back.job_id as string | null} until={until ?? null} mail={mailOn()} />}
      {open.map((r) => <p key={r.id} className="notice" role="status">{r.reason === "charged_after_stop" ? t("The bank charged {amount} after you turned it off. We’re returning it, you don’t have to do anything.", { amount: money(r.amount, r.currency, t.tag) }) : t("Your request to return {amount} was received on {at}. We’ll send the money within three working days.", { amount: money(r.amount, r.currency, t.tag), at: day(t, r.at) })}</p>)}
      {a.sub && (renewing || a.plan === "paid") && <Renewal price={money(a.sub.amount, a.sub.currency, t.tag)} status={a.sub.status as "active" | "stopping" | "stopped"} next={a.sub.nextChargeAt && longDay(t, a.sub.nextChargeAt)} until={until ?? null} card={a.sub.card} failed={!!a.sub.failedAt} renews={renewsIn(a.sub.currency, payConfig())} />}
      {info && !renewing && a.plan !== "beta" && !(a.plan === "paid" && a.sub?.status === "stopped") && <PlanCards info={info} more={a.plan === "paid"} />}
      {!info && a.plan !== "beta" && <p className="notice">{t("Payment is not connected yet.")}</p>}

      <section className="part"><h2>{a.plan === "paid" ? t("What’s included") : t("What a subscription adds")}</h2><Included bot={o.bot} /><p className="muted" style={{ marginTop: 14 }}>{t("The report, all jobs, the employer check and the application tracker are free with no time limit.")}</p></section>

      {shown.length > 0 && (
        <section className="part"><h2>{t("Payments")}</h2><div className="lines">{shown.map((x) => (
          <details key={x.id} className="receipt"><summary><span><b>{longDay(t, x.paidAt ?? x.createdAt)}</b><span className="muted">{planTitle(t, x.plan)}</span></span><span className="r"><b>{x.amount ? money(x.amount, x.currency, t.tag) : ""}</b><span className="muted">{x.amount ? t(ORDER_STATUS[x.status] ?? x.status) : t("gift")}</span></span></summary>
            <p className="muted small">{t("Number {id}{accessUntil}{code}.", { id: x.id, accessUntil: x.accessUntil && x.status === "approved" && t(". Access until {accessUntil}", { accessUntil: x.id === last?.id && until ? until : longDay(t, x.accessUntil) }), code: seller() && t(". Seller: {name}, {code}", { name: seller()!.name, code: seller()!.code }) })}</p></details>
        ))}</div>
          {canReturn && last && <p style={{ marginTop: 16 }}><RefundButton order={last.id} amount={money(canReturn.amount, last.currency, t.tag)} full={canReturn.reason === "first_14_days"} />{canReturn.reason === "first_14_days" && <span className="muted small"> {t("the full amount, until {date}", { date: longDay(t, new Date(+last.paidAt! + REFUND_DAYS * 86_400_000)) })}</span>}</p>}
        </section>
      )}
      <Contact />
    </div>
  );
}
