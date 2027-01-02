import Link from "next/link";
import { REFUND_DAYS, type Seller, sellerIn } from "@air/db";
import { offer } from "@/lib/pay";
import { money } from "@air/core";
import { Currency } from "./ways";
import { Key } from "./scene";
import { rich } from "@/lib/rich";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";

/** What the money buys. The Telegram lines stay out until the bot really works. */
export async function Included({ bot }: { bot: boolean }) {
  const t = await getT();
  return (
    <ul className="points">
      <li>{t("A letter for every job, only from facts you confirmed, up to 40 a day")}</li>
      <li>{t("What to move up in your CV for each job")}</li>
      {bot && <><li>{t("New jobs every morning at 9:00 in Telegram, not once a week")}</li><li>{t("Telegram reminders when it’s time to write to the recruiter")}</li></>}
    </ul>
  );
}

/** The way to reach us, known before there is anything to sell. */
export const support = () => { const email = process.env.SUPPORT_EMAIL, tg = process.env.SUPPORT_TELEGRAM?.replace(/^@/, ""); return { email, tg, any: !!(email || tg) }; };
export async function Reach() {
  const t = await getT();
  const { email, tg } = support();
  return <>{email && <a href={`mailto:${email}`}>{email}</a>}{email && tg && t(" or ")}{tg && <a href={`https://t.me/${tg}`} target="_blank" rel="noopener noreferrer">@{tg}</a>}</>;
}
export const Requisites = async ({ s }: { s: Seller }) => { const t = await getT(); return <>{rich(t, "{name}, company no. {code}. {address}{a}", { name: s.name, code: s.code, address: s.address, a: s.phone && <>. <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="nowrap">{s.phone}</a></> })}</>; };

const LINKS: [string, string][] = [["/about", msg("About us")], ["/how", msg("How we know")], ["/results", msg("Our results")], ["/terms", msg("Terms")], ["/refund", msg("Refunds")], ["/privacy", msg("Your data")]];
/** Who stands behind the page. Nothing is shown until the owner fills it in: empty brackets would be worse than silence. */
export async function Contact() {
  const t = await getT();
  const s = sellerIn(t.locale), c = support();
  return (
    <div className="who">
      <div>{s && <p><Requisites s={s} /></p>}{c.any && <p>{rich(t, "Questions? {reach}", { reach: <Reach /> })}</p>}<p className="muted">{t("AI Recruiter is not connected with the job boards it reads. We read open job pages and always take you to the original.")}</p></div>
      <nav aria-label={t("About the service")}>{LINKS.map(([h, name]) => <Link key={h} href={t.to(h)}>{t(name)}</Link>)}</nav>
    </div>
  );
}

/** The person behind the service, only in their own words. */
export async function Founder() {
  const t = await getT();
  const { FOUNDER_NAME: name, FOUNDER_TEXT: text, FOUNDER_PHOTO: photo } = process.env;
  if (!name || !text) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <div className="founder pin">{photo && <img src={photo} alt="" width={72} height={72} />}<div><h3>{name}</h3><p>{text}</p>{support().any && <p>{rich(t, "Write to me: {reach}", { reach: <Reach /> })}</p>}</div></div>;
}

/** The prices as we may name them today, each on its own key. */
export async function Prices({ start, cta }: { start: string; cta: string }) {
  const t = await getT();
  const o = await offer();
  return (
    <>
      <div className="hooks">
        <section className="hook free"><Key teeth={1} /><div><h3>{t("Front gate key")}</h3><p className="sum">{money(0, o.c, t.tag)}</p><p>{t("For good. No card.")}</p>
          <ul className="points"><li>{t("A report on your market")}</li><li>{t("All jobs, with the light in each window")}</li><li>{t("Application tracker")}</li><li>{t("3 letters for jobs you choose")}</li>{o.bot && <li>{t("A list in Telegram every Monday")}</li>}</ul></div></section>
        <section className="hook paid"><Key gold teeth={2} /><div><h3>{t("Key for a month")}</h3><p className="sum">{o.month}</p><p>{o.renews ? t("Renews every month until you turn it off.") : t("One payment.")}</p><p className="plus">{t("Everything in the free one, and also:")}</p><Included bot={o.bot} /></div></section>
        <section className="hook paid"><Key gold teeth={3} /><div><h3>{t("Key for 3 months")}</h3><p className="sum">{o.quarter}</p><p>{t("One payment, which is {perMonth} a month.", { perMonth: o.perMonth })}</p><p>{t("Same as the monthly one, and it never renews by itself.")}</p></div></section>
      </div>
      {o.choice.length > 1 && <Currency c={o.c} choice={o.choice} />}
      <div className="hooks-foot"><Link className="btn big" href={start}>{cta}</Link>
        <p>{o.open ? <>{rich(t, "Start with the free one and pay in your account whenever you like. {renews}If it isn’t for you, we return the full amount within {REFUND_DAYS} days. <a>How refunds work</a>", { renews: o.renews ? t("We remind you three days before a charge, and one tap turns it off. ") : t("Nothing is charged automatically. "), REFUND_DAYS, a: (c) => <Link href={t.to("/refund")}>{c}</Link> })}</> : t("While we are testing, payment is off and everything is open for free.")}</p></div>
    </>
  );
}
