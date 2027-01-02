import type { Metadata } from "next";
import Link from "next/link";
import { type RefundReason, listOrders, overview, planTitle, refundRequests, seller, tooOldForPaddle } from "@air/db";
import { Submit } from "@/components/client";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { payConfig } from "@/lib/pay";
import { ORDER_STATUS, ago, day, dayTime, fullDay } from "@/lib/ui";
import { refund, refundByHand } from "../actions";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";
import { rich } from "@/lib/rich";
import type { W } from "@/lib/t";
import { money } from "@air/core";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Payments") });
const WHY: Record<RefundReason, string> = { first_14_days: msg("within 14 days"), found_job: msg("found a job sooner"), charged_after_stop: msg("charged after it was turned off"), guarantee: msg("no job by the date, guarantee"), other: msg("other") };
/** "$38 + 798 ₴": currencies are never added up. */
const sums = (t: W, by: Record<string, number>) => Object.entries(by).filter(([, n]) => n).map(([c, n]) => money(n, c, t.tag)).join(" + ") || "0";
const SUB: Record<string, string> = { active: msg("renews"), stopping: msg("turning off"), stopped: msg("off") };

export default async function Payments({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const t = await getT();
  await requireAdmin();
  const { done, error } = await searchParams, p = payConfig();
  const [o, orders, refunds, subs] = await Promise.all([overview(sql), listOrders(sql), refundRequests(sql, { open: true }),
    sql<{ id: string; user_id: string; email: string; status: string; next_charge_at: Date | null; failed_at: Date | null }[]>`select s.id, s.user_id, u.email, s.status, s.next_charge_at, s.failed_at from subscriptions s join auth.users u on u.id = s.user_id where s.status in ('active','stopping') order by s.next_charge_at nulls last limit 200`]);
  const who = (r: { userId: string | null; email: string | null }) => (r.userId && r.email ? <Link href={`/admin/users/${r.userId}`}>{r.email}</Link> : <span className="muted">{t("account deleted")}</span>);
  return (
    <div className="page">
      <Flash text={error ? t("The payment provider didn’t return the money: {error}", { error }) : done === "refund" ? t("The money is returned, the person will get a letter") : done === "sent" && t("The refund is sent to Paddle. The person gets a letter once Paddle agrees")} bad={!!error} />
      <div className="head"><div><h1>{t("{revenue30d} in 30 days", { revenue30d: sums(t, o.revenue30d) })}</h1><p className="muted">{o.paying ? t("Paying now: {paying}, with renewal {active}.", { paying: o.paying, active: subs.filter((s) => s.status === "active").length }) : t("Nobody is paying right now.")}</p></div></div>
      {!p.wfp && !p.paddle ? <p className="notice">{t("No payment provider is connected yet: WFP_ACCOUNT and WFP_SECRET for hryvnias, PADDLE_* for dollars, in the .env file.")}</p> : !seller() ? <p className="notice">{t("Sales are off until .env has the seller details: SELLER_NAME, SELLER_CODE, SELLER_ADDRESS and SUPPORT_EMAIL.")}</p>
        : p.wfp && !p.wfp.password && <p className="notice">{t("In hryvnias a month is sold as one payment. To make the subscription renew by itself, add WFP_PASSWORD.")}</p>}

      {refunds.length > 0 && <section className="part" style={{ marginTop: 0 }}><h2>{t("Waiting for a refund")}</h2>{refunds.map((r) => (
        <div key={r.id} className="todo"><div><h3>{t("{amount} of {paid}, {reason}", { amount: money(r.amount, r.currency, t.tag), paid: money(r.paid, r.currency, t.tag), reason: t(WHY[r.reason]) })}</h3><p className="muted">{rich(t, "{r}, {toLowerCase}, requested {at}. Number {orderId}", { r: who(r), toLowerCase: planTitle(t, r.plan).toLowerCase(), at: ago(t, r.at), orderId: r.orderId })}</p>{r.reason === "guarantee" && <p className="muted">{t("Before sending, open the person’s page and look through a few of their applications.")}</p>}{tooOldForPaddle(r) && <p className="muted">{t("Paddle no longer returns this payment to the card: more than 120 days have passed. Send the money by a transfer and mark it here.")}</p>}</div>
          <form action={tooOldForPaddle(r) ? refundByHand : refund}><input type="hidden" name="request" value={r.id} />{r.sentAt ? <span className="tag">{t("sent to Paddle {at}", { at: ago(t, r.sentAt) })}</span> : <Submit className="btn sm" busy={t("Returning…")}>{tooOldForPaddle(r) ? t("I sent {amount} by a transfer", { amount: money(r.amount, r.currency, t.tag) }) : t("Return {amount}", { amount: money(r.amount, r.currency, t.tag) })}</Submit>}</form></div>))}</section>}

      {subs.length > 0 && <section className="part"><h2>{t("Subscriptions")}</h2><div className="table"><table><thead><tr><th>{t("Person")}</th><th>{t("Status")}</th><th>{t("Next charge")}</th></tr></thead>
        <tbody>{subs.map((s) => <tr key={s.id}><td>{who({ userId: s.user_id, email: s.email })}</td><td><span className={`tag ${s.failed_at ? "bad" : ""}`}>{s.failed_at ? t("bank declined") : t(SUB[s.status] ?? s.status)}</span></td><td>{day(t, s.next_charge_at)}</td></tr>)}</tbody></table></div></section>}

      {orders.length ? (
        <section className="part"><h2>{t("All payments")}</h2><div className="table"><table>
          <thead><tr><th>{t("When")}</th><th>{t("Person")}</th><th className="opt">{t("Length")}</th><th>{t("Amount")}</th><th>{t("Status")}</th><th className="opt">{t("Access until")}</th></tr></thead>
          <tbody>{orders.map((r) => (
            <tr key={r.id}><td className="nowrap">{dayTime(t, r.createdAt)}</td><td>{who(r)}</td><td className="opt">{planTitle(t, r.plan)}</td><td className="nowrap">{r.amount ? money(r.amount, r.currency, t.tag) : ""}</td>
              <td><span className={`tag ${r.amount && r.status === "approved" ? "ok" : r.status === "declined" ? "bad" : ""}`}>{r.amount ? t(ORDER_STATUS[r.status] ?? r.status) : t("gift##admin")}</span></td><td className="opt">{r.accessUntil ? fullDay(t, r.accessUntil) : ""}</td></tr>
          ))}</tbody>
        </table></div></section>
      ) : <div className="blank"><h2>{t("No payments yet")}</h2><p>{t("You can give access as a gift on a person’s page.")}</p><Link className="btn ghost" href="/admin/users">{t("To people")}</Link></div>}
    </div>
  );
}
