import Link from "next/link";
import { REFUND_DAYS, sellerIn } from "@air/db";
import { Reach, Requisites, support } from "@/components/offer";
import { offer, promised } from "@/lib/pay";
import { EDITION } from "@/lib/ui";
import { Keeper } from "@/components/notices";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("Terms"), "/terms");

export default async function Terms() {
  const t = await getT();
  const s = sellerIn(t.locale), o = await offer(), promise = await promised();
  return (
    <main className="plain wrap"><article>
      <h1>{t("Terms")}</h1>
      <section className="brief"><h2>{t("In short")}</h2><ul>
        <li>{t("Jobs, the report, the tracker and 3 letters are free, no card needed.")}</li>
        <li>{t("After that {month} a month{renews} or {quarter} for 3 months in one payment.", { month: o.month, quarter: o.quarter, renews: o.renews && t(" with renewal that one tap turns off,") })}</li>
        <li>{t("For the first {REFUND_DAYS} days after payment we return the full amount.", { REFUND_DAYS })}</li>
        <li>{promise ? rich(t, "We are not a recruitment agency. But if you keep the plan and there’s no job by your date, we return what you paid: <a>the rules</a>.", { a: (c) => <Link href={t.to("/guarantee")}>{c}</Link> }) : t("We are not a recruitment agency: we don’t place people in jobs and don’t promise an offer.")}</li>
        {support().any && <li>{rich(t, "Questions: {reach}.", { reach: <Reach /> })}</li>}</ul></section>
      {!s && <p className="notice">{t("While we are testing, payment is off. The seller’s details will appear here before the first sale.")}</p>}
      <h2>{t("1. Who provides the service")}</h2><p>{rich(t, "{email} This is a public offer to make a contract on the terms below.", { email: s ? <>{rich(t, "{requisites}. Email: <a>{email}</a>.", { requisites: <Requisites s={s} />, a: (c) => <a href={`mailto:${s.email}`}>{c}</a>, email: s.email })}</> : t("The AI Recruiter team, during free testing.") })}</p>
      <h2>{t("2. What this service is")}</h2><p>{t("A web program that compares your CV with open jobs, shows where the light is on, keeps a list of applications and prepares letters from facts the person has confirmed. The service is not an employment intermediary: it doesn’t select workers for employers, doesn’t negotiate with them and gets no payment from them.")}</p>
      <h2>{t("3. Jobs")}</h2><p>{t("Jobs belong to those who published them. We read open pages, lead to the original and are not connected with the sites where the jobs are published. Data can change between our updates.")}</p>
      <h2>{t("4. Free plan")}</h2><p>{t("The report, the job list, the job check, the application tracker and 3 letters written with AI. Simple template letters don’t count. The free plan never turns into a paid one by itself.")}</p>
      <h2>{t("5. Paid plan and price")}</h2><p>{t("Letters without the limit of three: up to 40 a day{bot}. A month costs {month}, three months {quarter}. The payment is taken by {provider}, we don’t see your card.", { month: o.month, quarter: o.quarter, provider: o.provider, bot: o.bot && t(", a daily list and reminders in Telegram") })}{o.c !== "UAH" && ` ${t("Outside Ukraine the seller of record is Paddle.com: it takes the payment, adds nothing on top of the price and pays the sales taxes of your country.")}`}</p>
      <h2>{t("6. How the contract is made")}</h2><p>{t("You choose the length, see the amount, the date your access ends and the date of the next charge, and press the payment button. The contract is made when the bank confirms the payment. The confirmation is under “Subscription” and in a letter.")}</p>
      <h2>{t("7. Length and renewal")}</h2><p>{t("Access opens once the bank confirms and lasts for the time you paid for, another payment adds to it. {renews}Three months don’t renew by themselves.", { renews: o.renews && t("A monthly subscription renews every month at the same price until you turn it off. We remind you three days before the charge. ") })}</p>
      <h2>{t("8. Refunds and cancelling")}</h2><p>{rich(t, "Within {REFUND_DAYS} days of the first payment we return the full amount without explanations. Other cases are described on the <a>Refunds</a> page.", { REFUND_DAYS, a: (c) => <Link href={t.to("/refund")}>{c}</Link> })}{promise && <> {rich(t, "The rules of the money-back guarantee are on <a>its own page</a> and are part of these terms.", { a: (c) => <Link href={t.to("/guarantee")}>{c}</Link> })}</>}</p>
      <h2>{t("9. Texts written with AI")}</h2><p>{t("An AI model writes the text and a program checks it, but mistakes are possible. Read it before sending: you send it, and in your own name. We don’t guarantee an answer, an interview or an offer.")}{promise && ` ${t("What we do guarantee is the money back under the rules above.")}`}</p>
      <h2>{t("10. Breaks in service")}</h2><p>{t("If the paid part doesn’t work for over a day, we extend your access by the same time. If a source of jobs is unavailable for over three days, we extend your access or return the money for the unused time.")}</p>
      <h2>{t("11. What we ask of you")}</h2><p>{t("Upload your own CV, confirm only the truth and don’t collect the service’s data automatically.")}</p>
      <h2>{t("12. Data")}</h2><p>{rich(t, "What we keep, who sees it and how to delete it is described on the <a>Your data</a> page.", { a: (c) => <Link href={t.to("/privacy")}>{c}</Link> })}</p>
      <h2>{t("13. If something is wrong")}</h2><p>{rich(t, "Write to us{Reach}. We’ll answer and try to sort it out. These terms don’t limit the consumer rights you have by the law of your country.", { Reach: support().any && <>: <Reach /></> })}</p>
      <h2>{t("14. Changes")}</h2><p>{t("We’ll tell you about new terms and prices in advance. The terms of the day you paid apply to the time you’ve already paid for.")}</p>
      <p className="muted small">{t("Version of {EDITION}.", { EDITION: t(EDITION) })}</p>
    </article><Keeper>{t("There’s no small print here. The cat checked and fell asleep.")}</Keeper></main>
  );
}
