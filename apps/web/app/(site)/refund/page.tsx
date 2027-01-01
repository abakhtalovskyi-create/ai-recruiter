import Link from "next/link";
import { PRICES, money } from "@air/core";
import { REFUND_DAYS, sellerIn } from "@air/db";
import { Reach, Requisites, support } from "@/components/offer";
import { offer } from "@/lib/pay";
import { Keeper } from "@/components/notices";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("Refunds"), "/refund");

export default async function Refund() {
  const t = await getT();
  const s = sellerIn(t.locale), o = await offer();
  return (
    <main className="plain wrap"><article>
      <h1>{t("Refunds")}</h1>
      {!o.open && <p className="notice">{t("While we are testing, payment is off. These rules start working together with it.")}</p>}
      <h2>{t("We return everything within {REFUND_DAYS} days", { REFUND_DAYS })}</h2><p>{t("After the first payment you have {REFUND_DAYS} days to change your mind. You don’t need a reason, and we don’t subtract the letters you used. The “Get a refund” button is in your account, under “Subscription”.", { REFUND_DAYS })}</p>
      <h2>{t("Found a job sooner")}</h2><p>{t("If you bought 3 months and found a job sooner, we count the months that have started at the monthly price, {month}, and return the rest. For example, in the second month that’s {second}, and in the first one {first}.", { month: o.month, second: money(PRICES[o.c].months_3 - 2 * PRICES[o.c].copilot_month, o.c, t.tag), first: money(PRICES[o.c].months_3 - PRICES[o.c].copilot_month, o.c, t.tag) })}</p>
      <h2>{t("How to turn the subscription off")}</h2><p>{t("Press “Turn renewal off” under “Subscription”. No letters, no questions. Access works until the end of the paid month. If the bank still charges something after that, we’ll return it ourselves.")}</p>
      <h2>{t("When the money will come")}</h2><p>{t("We send it within three working days to the same card, after that it depends on the bank, usually a few days.")}</p>
      <h2>{t("Something didn’t work or you were charged twice")}</h2><p>{rich(t, "Write to us{Reach}. We return an extra payment in full, and for days without access we return the money or extend your access.", { Reach: support().any && <>: <Reach /></> })}</p>
      <p className="muted small">{rich(t, "{s}If we can’t agree, you can turn to the consumer protection authority of your country. <a>Terms</a>", { s: s && <>{rich(t, "Seller: {requisites}.", { requisites: <Requisites s={s} /> })} </>, a: (c) => <Link href={t.to("/terms")}>{c}</Link> })}</p>
    </article><Keeper>{t("If it isn’t for you, it isn’t. We return the money without hard feelings.")}</Keeper></main>
  );
}
