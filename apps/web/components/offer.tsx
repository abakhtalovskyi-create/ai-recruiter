import Link from "next/link";
import { REFUND_DAYS, type Seller, seller } from "@air/db";
import { offer } from "@/lib/pay";
import { Key } from "./scene";

/** What the money buys. The Telegram lines stay out until the bot really works. */
export function Included({ bot }: { bot: boolean }) {
  return (
    <ul className="points">
      <li>Відгук під кожну вакансію, лише з твоїх підтверджених фактів, до 40 на день</li>
      <li>Що підняти вище в резюме під конкретну вакансію</li>
      {bot && <><li>Нові вакансії щоранку о 9:00 у Telegram, а не раз на тиждень</li><li>Нагадування в Telegram, коли час написати рекрутеру</li></>}
    </ul>
  );
}

/** The way to reach us, known before there is anything to sell. */
export const support = () => { const email = process.env.SUPPORT_EMAIL, tg = process.env.SUPPORT_TELEGRAM?.replace(/^@/, ""); return { email, tg, any: !!(email || tg) }; };
export function Reach() {
  const { email, tg } = support();
  return <>{email && <a href={`mailto:${email}`}>{email}</a>}{email && tg && " або "}{tg && <a href={`https://t.me/${tg}`} target="_blank" rel="noopener noreferrer">@{tg}</a>}</>;
}
export const Requisites = ({ s }: { s: Seller }) => <>{s.name}, код {s.code}. {s.address}{s.phone && <>. <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="nowrap">{s.phone}</a></>}</>;

const LINKS: [string, string][] = [["/about", "Про нас"], ["/how", "Як рахуємо відповіді"], ["/terms", "Умови"], ["/refund", "Повернення грошей"], ["/privacy", "Твої дані"]];
/** Who stands behind the page. Nothing is shown until the owner fills it in: empty brackets would be worse than silence. */
export function Contact() {
  const s = seller(), c = support();
  return (
    <div className="who">
      <div>{s && <p><Requisites s={s} /></p>}{c.any && <p>Питання? <Reach /></p>}<p className="muted">AI-рекрутер не пов’язаний із Djinni. Ми читаємо відкриті сторінки вакансій і завжди ведемо на оригінал.</p></div>
      <nav aria-label="Про сервіс">{LINKS.map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}</nav>
    </div>
  );
}

/** The person behind the service, only in their own words. */
export function Founder() {
  const { FOUNDER_NAME: name, FOUNDER_TEXT: text, FOUNDER_PHOTO: photo } = process.env;
  if (!name || !text) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <div className="founder pin">{photo && <img src={photo} alt="" width={72} height={72} />}<div><h3>{name}</h3><p>{text}</p>{support().any && <p>Пиши мені: <Reach /></p>}</div></div>;
}

/** The prices as we may name them today, each on its own key. */
export function Prices({ start, cta }: { start: string; cta: string }) {
  const o = offer();
  return (
    <>
      <div className="hooks">
        <section className="hook free"><Key teeth={1} /><div><h3>Ключ від двору</h3><p className="sum">0<small>₴</small></p><p>Назавжди. Без картки.</p>
          <ul className="points"><li>Звіт про твій ринок</li><li>Усі вакансії з поясненням, де відповідають</li><li>Трекер заявок</li><li>3 відгуки під вакансії на вибір</li>{o.bot && <li>Добірка в Telegram щопонеділка</li>}</ul></div></section>
        <section className="hook paid"><Key gold teeth={2} /><div><h3>Ключ на місяць</h3><p className="sum">399<small>₴</small></p><p>{o.renews ? "Продовжується щомісяця, доки не вимкнеш." : "Один платіж."}</p><p className="plus">Усе безкоштовне, а ще:</p><Included bot={o.bot} /></div></section>
        <section className="hook paid"><Key gold teeth={3} /><div><h3>Ключ на 3 місяці</h3><p className="sum">899<small>₴</small></p><p>Один платіж, виходить 300 ₴ на місяць.</p><p>Те саме, що в місячному, і сам не продовжується.</p></div></section>
      </div>
      <div className="hooks-foot"><Link className="btn big" href={start}>{cta}</Link>
        <p>{o.open ? <>Почни з безкоштовного, оплатити можна в кабінеті будь-коли. {o.renews ? "За три дні до списання нагадаємо, вимкнути можна одним дотиком. " : "Автоматичних списань немає. "}Не підійде, повернемо всю суму протягом {REFUND_DAYS} днів. <Link href="/refund">Як повернути</Link></> : "Поки триває тестування, оплата вимкнена і все відкрито безкоштовно."}</p></div>
    </>
  );
}
