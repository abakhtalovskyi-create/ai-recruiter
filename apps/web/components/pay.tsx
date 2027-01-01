"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { payState, refundNow, resumeRenewal, startPayment, stopRenewal } from "@/app/actions";
import { jobHref } from "@/lib/href";
import type { PayInfo } from "@/lib/pay";
import { Sheet, type SheetState, useSheet } from "./sheet";
import { useToast } from "./toast";
import { Currency } from "./ways";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import type { W } from "@/lib/t";
import { useT } from "@/components/i18n";

export type PlanKey = "copilot_month" | "months_3";
const NAME: Record<PlanKey, string> = { months_3: msg("3 months"), copilot_month: msg("Month") };
const sum = (i: PayInfo, p: PlanKey) => (p === "months_3" ? i.quarter : i.month);

/** The last screen before the bank: what is taken now, what later, and who takes it. */
function Confirm({ plan, info, jobId, back }: { plan: PlanKey; info: PayInfo; jobId?: string; back?: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(""), renews = plan === "copilot_month" && info.renews;
  // Coming back from the bank restores this page as it was, with the button still pressed.
  useEffect(() => { const on = () => setBusy(false); addEventListener("pageshow", on); return () => removeEventListener("pageshow", on); }, []);
  const go = async () => {
    setBusy(true); setBad("");
    const r = await startPayment(plan, jobId).catch(() => ({ error: t("We couldn’t open the payment. Check your internet connection.") }));
    if ("error" in r) { setBusy(false); setBad(r.error); return; }
    if (!r.fields.length) { location.assign(r.url); return; }
    const f = document.createElement("form"); f.method = "post"; f.action = r.url; f.acceptCharset = "utf-8";
    for (const [k, v] of r.fields) { const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.append(i); }
    document.body.append(f); f.submit();
  };
  return (
    <>
      <h2>{renews ? t("Subscription, by the month") : t("Access for {months_3}", { months_3: plan === "months_3" ? t("3 months") : t("a month") })}</h2>
      <dl className="bill">
        <div><dt>{t("Today")}</dt><dd><b>{sum(info, plan)}</b></dd></div>
        <div><dt>{renews ? t("Next") : t("Access until")}</dt><dd>{renews ? <>{rich(t, "{plan} every month, next time on <span>{next}</span>", { plan: sum(info, plan), span: (c) => <span className="nowrap">{c}</span>, next: info.next })}</> : info.until[plan]}</dd></div>
      </dl>
      <p>{renews ? t("We’ll write three days before the charge. One tap turns renewal off.") : t("This is one payment, nothing will be charged after it.")} {info.first && t("If it isn’t for you, we return the full amount within 14 days.")}</p>
      {bad && <p className="notice error" role="alert">{bad}</p>}
      <button className="btn big" onClick={go} disabled={busy}>{busy ? t("Opening the payment page…") : renews ? t("Subscribe for {plan}", { plan: sum(info, plan) }) : t("Pay {plan}", { plan: sum(info, plan) })}</button>
      <p className="muted small">{rich(t, "Payment is on a secure page of {provider}, we don’t see your card. By pressing the button you accept the <a>terms</a>{renews}. Seller: {name}, {code}.", { provider: info.provider, a: (c) => <a href={t.to("/terms")} target="_blank">{c}</a>, renews: renews && t(" and the monthly charge"), name: info.seller.name, code: info.seller.code })}</p>
      {back && <button className="link center" onClick={back}>{t("Another term")}</button>}
    </>
  );
}

/** Opens over the vacancy when the free letters are over, with what we already know about this very vacancy. */
export function PaySheet({ s, info, jobId, pitch, weak }: { s: SheetState; info: PayInfo; jobId: string; pitch: string[]; /** They rarely answer or it hardly fits: better say so than sell. */ weak: boolean }) {
  const t = useT();
  const [plan, setPlan] = useState<PlanKey | null>(null), router = useRouter();
  useEffect(() => { if (!s.on) setPlan(null); }, [s.on]);
  return (
    <Sheet s={s} label={t("Subscription")}>
      {plan ? <Confirm plan={plan} info={info} jobId={jobId} back={() => setPlan(null)} /> : <>
        <h2>{t("The 3 free letters are used up")}</h2>
        <p className="muted">{weak ? t("Worth knowing about this job:") : t("There is enough to write a letter for this job:")}</p>
        <ul className="points">{pitch.map((x) => <li key={x}>{x}</li>)}</ul>
        {weak && <p><button className="link" onClick={() => s.close(() => router.push("/app/jobs"))}>{t("Show better jobs")}</button></p>}
        <button className="btn big" onClick={() => setPlan("months_3")}>{t("3 months for {months_3}", { months_3: sum(info, "months_3") })}</button>
        <p className="muted small center">{t("{perMonth} a month, one payment", { perMonth: info.perMonth })}</p>
        <button className="btn ghost big" onClick={() => setPlan("copilot_month")}>{t("A month for {copilot_month}", { copilot_month: sum(info, "copilot_month") })}</button>
        <p className="muted small center">{info.renews ? t("Renews every month, one tap turns it off") : t("One payment, no automatic renewal")}</p>
        <button className="link center" onClick={() => s.close()}>{t("I’ll write it myself")}</button>
        <p className="muted small center">{t("Jobs, the report and applications stay free.")}</p>
      </>}
    </Sheet>
  );
}

/** Two terms of the same thing, on the subscription page. */
export function PlanCards({ info, more }: { info: PayInfo; /** Adding to what is already paid. */ more: boolean }) {
  const t = useT();
  const s = useSheet(), [plan, setPlan] = useState<PlanKey>("months_3");
  const pick = (p: PlanKey) => { setPlan(p); s.open(); };
  return (
    <>
      {info.choice.length > 1 && <Currency c={info.c} choice={info.choice} />}
      <div className="plans">
        <section className="plan sun"><header><h2>{t(NAME.months_3)}</h2><span>{t("{perMonth} a month", { perMonth: info.perMonth })}</span></header><p className="sum">{info.quarter}</p>
          <p>{t("One payment, no automatic renewal. If you find a job sooner, we recount at the monthly price and return the rest.")}</p><button className="btn big" onClick={() => pick("months_3")}>{more ? t("Add 3 months") : t("Pay")}</button></section>
        <section className="plan"><header><h2>{t(NAME.copilot_month)}</h2><span>{info.renews ? t("renews every month") : t("one payment")}</span></header><p className="sum">{info.month}</p>
          <p>{info.renews ? t("We’ll remind you three days before the charge. One tap on this page turns it off.") : t("No automatic charges. If you want another month, you pay for it separately.")}</p><button className="btn ghost big" onClick={() => pick("copilot_month")}>{more ? t("Add a month") : info.renews ? t("Subscribe") : t("Pay")}</button></section>
      </div>
      <Sheet s={s} label={t("Payment")}><Confirm plan={plan} info={info} /></Sheet>
    </>
  );
}

/** After the bank: asks our own records, never the address, whether the money came. */
export function AfterBank({ order, status, jobId, until, mail }: { order: string; status: string; jobId: string | null; until: string | null; mail: boolean }) {
  const t = useT();
  const [now, setNow] = useState(status), [late, setLate] = useState(false), router = useRouter(), t0 = useRef(0);
  useEffect(() => {
    if (now !== "created") return;
    t0.current ||= Date.now();
    const h = setInterval(async () => {
      if (Date.now() - t0.current > 60_000) { setLate(true); clearInterval(h); return; }
      const r = await payState(order).catch(() => null);
      if (r && r.status !== "created") { setNow(r.status); router.refresh(); }
    }, 2000);
    return () => clearInterval(h);
  }, [now, order, router]);
  // They paid for a letter to one vacancy: back there, and the letter starts writing itself.
  useEffect(() => { if (now === "approved" && jobId) { const h = setTimeout(() => router.replace(`${jobHref(jobId)}?write=1`), 1800); return () => clearTimeout(h); } }, [now, jobId, router]);
  if (now === "approved") return <section className="after-pay ok" role="status"><h2>{t("Payment received")}</h2><p>{until && t("Access until {until}. ", { until })}{mail && t("The receipt is on its way to your email. ")}{jobId ? t("Taking you back to the job and writing the letter…") : t("Now you can get a letter for every job.")}</p>{jobId ? <Link className="btn" href={`${jobHref(jobId)}?write=1`}>{t("To the job")}</Link> : <Link className="btn" href="/app/jobs">{t("To the jobs")}</Link>}</section>;
  if (now === "created") return <section className="after-pay" role="status"><h2>{late ? t("The bank hasn’t confirmed the payment yet") : t("Checking the payment…")}</h2><p>{late ? <>{t("If you closed the payment page without paying, nothing will be charged. If the money has been charged, access opens by itself as soon as the confirmation arrives. Has it been over 15 minutes? Send us the number {order}.", { order })}</> : t("It usually takes up to a minute. You can keep the page open.")}</p>{jobId && late && <Link className="btn ghost" href={jobHref(jobId)}>{t("Back to the job")}</Link>}</section>;
  return <section className="after-pay bad" role="status"><h2>{now === "refunded" ? t("The money for this payment has been returned") : t("The payment didn’t go through")}</h2><p>{now === "refunded" ? t("Banks take a few days to show it.") : t("The bank declined it. Try another card or check your limit for online payments.")}</p></section>;
}

/** The renewal, with one button. No questions asked. */
export function Renewal({ price, status, next, until, card, failed, renews }: { price: string; status: "active" | "stopping" | "stopped"; next: string | null; until: string | null; card: string | null; failed: boolean; renews: boolean }) {
  const t = useT();
  const [busy, start] = useTransition(), toast = useToast();
  const stop = () => start(async () => { const r = await stopRenewal().catch(() => null); toast(r === "stopped" ? t("Renewal is off, we won’t charge anything more") : r === "stopping" ? t("Got it. Waiting for the bank to confirm") : t("We couldn’t turn it off. Try again."), { bad: !r || r === "none" }); });
  const resume = () => start(async () => { const ok = await resumeRenewal().catch(() => false); toast(ok ? t("Renewal is on again") : t("We couldn’t turn it on. Try again."), { bad: !ok }); });
  return (
    <section className="plan"><header><h2>{t("Month, {month}", { month: price })}</h2><span>{status === "active" ? t("renews") : t("won’t renew")}</span></header>
      {status === "active" ? <><p className="when">{rich(t, "Next charge on <b>{next}</b>{g}", { b: (c) => <b>{c}</b>, next, g: card && <>{rich(t, " from the card <span>•• {g}</span>", { span: (c) => <span className="nowrap">{c}</span>, g: card.replace(/\D/g, "").slice(-4) })}</> })}</p><p className="muted">{failed ? t("The bank declined the last payment. It will be tried again.") : t("We’ll remind you three days before.")}</p><button className="btn ghost big" disabled={busy} onClick={stop}>{busy ? t("Turning off…") : t("Turn renewal off")}</button></>
        : status === "stopping" ? <><p className="when">{t("Turning renewal off")}</p><p className="muted">{t("Your wish is recorded, we’re waiting for the bank. If it manages to charge something, we’ll return it without you asking.")}</p></>
          : <><p className="when">{t("We won’t charge anything more")}</p><p className="muted">{t("Access works until {until}. After that you keep the jobs, the report, your applications and all your texts.", { until })}</p>{renews && <button className="btn ghost big" disabled={busy} onClick={resume}>{busy ? t("Turning on…") : t("Turn it on again")}</button>}</>}
    </section>
  );
}

export function RefundButton({ order, amount, full }: { order: string; amount: string; full: boolean }) {
  const t = useT();
  const s = useSheet(), [busy, start] = useTransition(), toast = useToast();
  return (
    <>
      <button className="link" onClick={s.open}>{full ? t("Get a refund") : t("I’ve found a job, return {amount}", { amount })}</button>
      <Sheet s={s} label={t("Refunds")}>
        <h2>{t("Return {amount}?", { amount })}</h2>
        <p>{t("The money will come to the same card. You don’t have to explain why.{full}", { full: !full && t(" Months that have started are counted at the monthly price, and we return the rest.") })}</p>
        <p className="muted">{t("Paid access will close, and the jobs, report, applications and finished texts will stay.")}</p>
        <button className="btn big" disabled={busy} onClick={() => start(async () => { const r = await refundNow(order).catch(() => null); s.close(); toast(r ? t("Request received") : t("We couldn’t send the request. Try again."), { bad: !r }); })}>{busy ? t("Sending…") : t("Yes, return it")}</button>
        <button className="link center" onClick={() => s.close()}>{t("No, keep it")}</button>
      </Sheet>
    </>
  );
}
