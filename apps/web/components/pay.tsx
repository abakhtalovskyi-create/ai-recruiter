"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { payState, refundNow, resumeRenewal, startPayment, stopRenewal } from "@/app/actions";
import { jobHref } from "@/lib/href";
import type { PayInfo } from "@/lib/pay";
import { Sheet, type SheetState, useSheet } from "./sheet";
import { useToast } from "./toast";

export type PlanKey = "copilot_month" | "months_3";
const NAME: Record<PlanKey, string> = { months_3: "3 місяці", copilot_month: "Місяць" }, SUM: Record<PlanKey, number> = { months_3: 899, copilot_month: 399 };
const sum = (p: PlanKey) => `${SUM[p]}\u00a0₴`;

/** The last screen before the bank: what is taken now, what later, and who takes it. */
function Confirm({ plan, info, jobId, back }: { plan: PlanKey; info: PayInfo; jobId?: string; back?: () => void }) {
  const [busy, setBusy] = useState(false), toast = useToast(), renews = plan === "copilot_month" && info.renews;
  // Coming back from the bank restores this page as it was, with the button still pressed.
  useEffect(() => { const on = () => setBusy(false); addEventListener("pageshow", on); return () => removeEventListener("pageshow", on); }, []);
  const go = async () => {
    setBusy(true);
    const r = await startPayment(plan, jobId).catch(() => ({ error: "Не вдалося відкрити оплату. Перевір інтернет." }));
    if ("error" in r) { setBusy(false); toast(r.error, { bad: true }); return; }
    const f = document.createElement("form"); f.method = "post"; f.action = r.url; f.acceptCharset = "utf-8";
    for (const [k, v] of r.fields) { const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.append(i); }
    document.body.append(f); f.submit();
  };
  return (
    <>
      <h2>{renews ? "Підписка на місяць" : `Доступ на ${plan === "months_3" ? "3 місяці" : "місяць"}`}</h2>
      <dl className="bill">
        <div><dt>Сьогодні</dt><dd><b>{sum(plan)}</b></dd></div>
        <div><dt>{renews ? "Далі" : "Доступ до"}</dt><dd>{renews ? <>{sum(plan)} щомісяця, наступного разу <span className="nowrap">{info.next}</span></> : info.until[plan]}</dd></div>
      </dl>
      <p>{renews ? "За три дні до списання напишемо. Вимкнути продовження можна одним дотиком." : "Це один платіж, далі нічого не спишеться."} {info.first && "Не підійде, повернемо всю суму протягом 14 днів."}</p>
      <button className="btn big" onClick={go} disabled={busy}>{busy ? "Відкриваємо сторінку банку…" : renews ? `Підписатися за ${sum(plan)}` : `Оплатити ${sum(plan)}`}</button>
      <p className="muted small">Оплата на захищеній сторінці WayForPay, даних картки ми не бачимо. Натискаючи кнопку, ти приймаєш <a href="/terms" target="_blank">умови</a>{renews && " і щомісячне списання"}. Продавець: {info.seller.name}, {info.seller.code}.</p>
      {back && <button className="link center" onClick={back}>Інший строк</button>}
    </>
  );
}

/** Opens over the vacancy when the free letters are over, with what we already know about this very vacancy. */
export function PaySheet({ s, info, jobId, pitch, weak }: { s: SheetState; info: PayInfo; jobId: string; pitch: string[]; /** They rarely answer or it hardly fits: better say so than sell. */ weak: boolean }) {
  const [plan, setPlan] = useState<PlanKey | null>(null), router = useRouter();
  useEffect(() => { if (!s.on) setPlan(null); }, [s.on]);
  return (
    <Sheet s={s} label="Підписка">
      {plan ? <Confirm plan={plan} info={info} jobId={jobId} back={() => setPlan(null)} /> : <>
        <h2>3 безкоштовні відгуки вже використано</h2>
        <p className="muted">{weak ? "Про цю вакансію варто знати:" : "Для цієї вакансії є з чого скласти відгук:"}</p>
        <ul className="points">{pitch.map((x) => <li key={x}>{x}</li>)}</ul>
        {weak && <p><button className="link" onClick={() => s.close(() => router.push("/app/jobs"))}>Показати кращі вакансії</button></p>}
        <button className="btn big" onClick={() => setPlan("months_3")}>3 місяці за {sum("months_3")}</button>
        <p className="muted small center">300 ₴ на місяць, один платіж</p>
        <button className="btn ghost big" onClick={() => setPlan("copilot_month")}>Місяць за {sum("copilot_month")}</button>
        <p className="muted small center">{info.renews ? "Продовжується щомісяця, вимкнути можна одним дотиком" : "Один платіж, без автопродовження"}</p>
        <button className="link center" onClick={() => s.close()}>Напишу самостійно</button>
        <p className="muted small center">Вакансії, звіт і заявки лишаються безкоштовними.</p>
      </>}
    </Sheet>
  );
}

/** Two terms of the same thing, on the subscription page. */
export function PlanCards({ info, more }: { info: PayInfo; /** Adding to what is already paid. */ more: boolean }) {
  const s = useSheet(), [plan, setPlan] = useState<PlanKey>("months_3");
  const pick = (p: PlanKey) => { setPlan(p); s.open(); };
  return (
    <>
      <div className="plans">
        <section className="plan sun"><header><h2>{NAME.months_3}</h2><span>300 ₴ на місяць</span></header><p className="sum">899<small>₴</small></p>
          <p>Один платіж, без автопродовження. Знайдеш роботу раніше, перерахуємо за ціною місяця і повернемо решту.</p><button className="btn big" onClick={() => pick("months_3")}>{more ? "Додати 3 місяці" : "Оплатити"}</button></section>
        <section className="plan"><header><h2>{NAME.copilot_month}</h2><span>{info.renews ? "продовжується щомісяця" : "один платіж"}</span></header><p className="sum">399<small>₴</small></p>
          <p>{info.renews ? "Нагадаємо за три дні до списання. Вимкнути можна одним дотиком на цій сторінці." : "Без автоматичних списань. Захочеш ще місяць, оплатиш його окремо."}</p><button className="btn ghost big" onClick={() => pick("copilot_month")}>{more ? "Додати місяць" : info.renews ? "Підписатися" : "Оплатити"}</button></section>
      </div>
      <Sheet s={s} label="Оплата"><Confirm plan={plan} info={info} /></Sheet>
    </>
  );
}

/** After the bank: asks our own records, never the address, whether the money came. */
export function AfterBank({ order, status, jobId, until, mail }: { order: string; status: string; jobId: string | null; until: string | null; mail: boolean }) {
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
  if (now === "approved") return <section className="after-pay ok" role="status"><h2>Оплату отримано</h2><p>{until && `Доступ до ${until}. `}{mail && "Квитанція вже їде на пошту. "}{jobId ? "Повертаємо до вакансії і складаємо відгук…" : "Тепер відгук можна скласти під кожну вакансію."}</p>{jobId ? <Link className="btn" href={`${jobHref(jobId)}?write=1`}>До вакансії</Link> : <Link className="btn" href="/app/jobs">До вакансій</Link>}</section>;
  if (now === "created") return <section className="after-pay" role="status"><h2>{late ? "Банк ще не підтвердив оплату" : "Перевіряємо оплату…"}</h2><p>{late ? <>Якщо сторінку банку закрито без оплати, нічого не спишеться. Якщо гроші вже списано, доступ відкриється сам, щойно прийде підтвердження. Минуло понад 15 хвилин? Напиши нам номер {order}.</> : "Зазвичай це до хвилини. Сторінку можна не закривати."}</p>{jobId && late && <Link className="btn ghost" href={jobHref(jobId)}>Повернутися до вакансії</Link>}</section>;
  return <section className="after-pay bad" role="status"><h2>{now === "refunded" ? "Гроші за цю оплату повернуто" : "Оплата не пройшла"}</h2><p>{now === "refunded" ? "Банк зараховує їх за кілька днів." : "Банк її відхилив. Спробуй іншу картку або перевір ліміт на оплати в інтернеті."}</p></section>;
}

/** The renewal, with one button. No questions asked. */
export function Renewal({ status, next, until, card, failed, renews }: { status: "active" | "stopping" | "stopped"; next: string | null; until: string | null; card: string | null; failed: boolean; renews: boolean }) {
  const [busy, start] = useTransition(), toast = useToast();
  const stop = () => start(async () => { const r = await stopRenewal().catch(() => null); toast(r === "stopped" ? "Продовження вимкнено, більше нічого не спишемо" : r === "stopping" ? "Прийняли. Чекаємо на підтвердження банку" : "Не вдалося вимкнути. Спробуй ще раз.", { bad: !r || r === "none" }); });
  const resume = () => start(async () => { const ok = await resumeRenewal().catch(() => false); toast(ok ? "Продовження знову увімкнено" : "Не вдалося увімкнути. Спробуй ще раз.", { bad: !ok }); });
  return (
    <section className="plan"><header><h2>Місяць, 399 ₴</h2><span>{status === "active" ? "продовжується" : "не продовжиться"}</span></header>
      {status === "active" ? <><p className="when">Наступне списання <b>{next}</b>{card && <> з картки <span className="nowrap">•• {card.replace(/\D/g, "").slice(-4)}</span></>}</p><p className="muted">{failed ? "Минулого разу банк відхилив платіж. WayForPay спробує ще раз." : "Нагадаємо за три дні."}</p><button className="btn ghost big" disabled={busy} onClick={stop}>{busy ? "Вимикаємо…" : "Вимкнути продовження"}</button></>
        : status === "stopping" ? <><p className="when">Вимикаємо продовження</p><p className="muted">Бажання записано, чекаємо на відповідь банку. Якщо він встигне щось списати, повернемо без твого запиту.</p></>
          : <><p className="when">Більше нічого не спишемо</p><p className="muted">Доступ працює до {until}. Далі лишаться вакансії, звіт, заявки й усі твої тексти.</p>{renews && <button className="btn ghost big" disabled={busy} onClick={resume}>{busy ? "Вмикаємо…" : "Увімкнути знову"}</button>}</>}
    </section>
  );
}

export function RefundButton({ order, amount, full }: { order: string; amount: string; full: boolean }) {
  const s = useSheet(), [busy, start] = useTransition(), toast = useToast();
  return (
    <>
      <button className="link" onClick={s.open}>{full ? "Повернути гроші" : `Роботу знайдено, повернути ${amount}`}</button>
      <Sheet s={s} label="Повернення грошей">
        <h2>Повернути {amount}?</h2>
        <p>Гроші прийдуть на ту саму картку. Пояснювати причину не треба.{!full && " Уже розпочаті місяці рахуємо за ціною місячної підписки, решту повертаємо."}</p>
        <p className="muted">Платний доступ закриється, а вакансії, звіт, заявки й готові тексти лишаться.</p>
        <button className="btn big" disabled={busy} onClick={() => start(async () => { const r = await refundNow(order).catch(() => null); s.close(); toast(r ? "Запит прийнято" : "Не вдалося надіслати запит. Спробуй ще раз.", { bad: !r }); })}>{busy ? "Надсилаємо…" : "Так, повернути"}</button>
        <button className="link center" onClick={() => s.close()}>Ні, залишити</button>
      </Sheet>
    </>
  );
}
