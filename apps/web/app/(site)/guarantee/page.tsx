import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ENOUGH, MARKET_ENOUGH, PAUSE_DAYS, WEEK_GOAL, neededWeeks, termWeeks } from "@air/core";
import { journeyOf, promisesLeft } from "@air/db";
import { Keeper } from "@/components/notices";
import { Reach, support } from "@/components/offer";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getT, here, pageMeta } from "@/lib/i18n";
import { promised } from "@/lib/pay";
import { rich } from "@/lib/rich";
import { msg } from "@air/core/src/i18n/t";

export const generateMetadata = async (): Promise<Metadata> => ((await promised()) ? pageMeta(msg("Money-back guarantee"), "/guarantee") : { robots: { index: false } });

/** One line for every length of the term, in words the reader knows. */
const WHO: [string, string][] = [["Data Analyst", msg("Analysts, data and AI, DevOps, support, recruiters")], ["Python Developer", msg("Developers, testers, product and project managers, marketing, sales, HR")], ["UI/UX Designer", msg("Designers")]];

export default async function Guarantee() {
  const [t, on, user, { country }] = await Promise.all([getT(), promised(), currentUser(), here()]);
  // Those who already have the guarantee can always read its rules, wherever they are now.
  if (!on && !(user && (await journeyOf(sql, user.id))?.guaranteed)) notFound();
  const rows = [...WHO.map(([role, name]): [string, number] => [t(name), termWeeks(role, { country })]), [t("Heads and directors, 2D and 3D artists"), termWeeks("UI/UX Designer", { country, seniority: "director" })] as [string, number]];
  const left = await promisesLeft(sql), pct = Math.round(ENOUGH * 100), weeks = PAUSE_DAYS / 7;
  return (
    <main className="plain wrap"><article>
      <h1>{t("A job by the date, or your money back")}</h1>
      <p className="lead">{t("We name the date before you agree. If you keep the plan and there’s no job by then, we return everything you paid for it. All the conditions are on this page.")}</p>
      {!left && <p className="notice">{t("All the places in the first group are taken. Those who already have the guarantee keep it.")}</p>}
      <h2>{t("How long it takes")}</h2><p>{t("It depends on the occupation. The weeks are about twice the usual length of a search. Moving to another occupation adds eight weeks.")}</p>
      <table className="sheet"><thead><tr><th>{t("Who")}</th><th className="r">{t("Weeks")}</th><th className="r">{t("Have to count")}</th></tr></thead><tbody>{rows.map(([name, n]) => <tr key={name}><td>{name}</td><td className="r">{n}</td><td className="r">{neededWeeks(n)}</td></tr>)}</tbody></table>
      <h2>{t("What you do")}</h2><p>{t("A week counts when you have sent {goal} applications and done the one step we set for that week, for example rewritten the headline of your CV. If we showed you fewer than {goal} suitable jobs, that smaller number is enough. At least {pct}% of the weeks have to count.", { goal: WEEK_GOAL, pct })}</p>
      <p>{t("You mark applications as sent and write a line about the step in your account. There you also see at any moment which weeks are counted and how many can still be missed.")}</p>
      <h2>{t("What counts as a job")}</h2><p>{t("Any paid job or contract you accepted, with our help or without it. Also an offer you turned down although it met the pay, format and country in your profile.")}</p>
      <h2>{t("Who can get it")}</h2><p>{t("Those who have a subscription and a direction with at least {n} suitable open jobs in 30 days. With fewer we won’t promise, and will first offer a wider search or another direction.", { n: MARKET_ENOUGH })}</p>
      <h2>{t("If life gets in the way")}</h2><p>{t("Take a pause: up to {weeks} weeks in all. The date moves by the same number of days. A change of direction begins a new count, and the payments stay covered if you’ve kept the plan until then.", { weeks })}</p>
      <h2>{t("How the money is returned")}</h2><p>{t("After the date a button appears in your account. One press, no letters to write. We return every payment that gave access after the day the guarantee began, in full, within three working days. If a payment is too old to go back to the card, we’ll ask where to send it.")}</p>
      <p>{t("Before sending we look through a few of the applications you marked. We return nothing if they weren’t really sent.")}</p>
      <h2>{t("When there’s no refund")}</h2><ul><li>{t("Too many weeks were missed.")}</li><li>{t("You stopped the subscription: weeks without it don’t count.")}</li><li>{t("You narrowed the search after the start: then the goal stays at {goal} applications even when there are fewer jobs.", { goal: WEEK_GOAL })}</li></ul>
      <p>{rich(t, "The right to return the first payment within 14 days works regardless of all this: <a>Refunds</a>.", { a: (c) => <Link href={t.to("/refund")}>{c}</Link> })}</p>
      <h2>{t("If the rules change")}</h2><p>{t("The ones you agreed to stay with you until your date.")}</p>
      {support().any && <p>{rich(t, "Questions: {reach}.", { reach: <Reach /> })}</p>}
    </article><Keeper>{t("The cat has read the rules twice. No traps, he says.")}</Keeper></main>
  );
}
