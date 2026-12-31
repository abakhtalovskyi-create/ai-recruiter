import Link from "next/link";
import { REFUND_DAYS } from "@air/db";
import { CheckVacancy, Proof, Stairwell } from "@/components/landing";
import { Missing, Notice } from "@/components/notices";
import { Founder, Prices } from "@/components/offer";
import { Cat, Roofs, Walker } from "@/components/scene";
import { Street } from "@/components/street";
import { currentUser } from "@/lib/auth";
import { sampleCheck } from "@/lib/check";
import { FIELDS, type Spot, market } from "@/lib/market";
import { offer } from "@/lib/pay";
import { num } from "@/lib/ui";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [{ deleted }, user, spots] = await Promise.all([searchParams, currentUser(), market()]), o = offer();
  const start = user ? "/app" : "/register", cta = user ? "До мого кабінету" : "Знайти мої вакансії", active = spots.filter((s) => s.l === 3);
  // Only good examples: nobody asked us to hold a company up as a bad one.
  const fine = active.filter((s) => s.t.length < 34 && s.a != null && s.a > 3 && s.a < 60 && (s.p ?? 99) <= 7 && !/батальйон|бригад|бпла|fpv/i.test(`${s.t} ${s.c}`)), examples: Spot[] = [];
  for (const s of fine) if (examples.length < 3 && !examples.some((x) => x.g === s.g)) examples.push(s);
  const sample = examples[0] ? await sampleCheck(examples[0].id) : null;
  const known = spots.filter((s) => s.l > 0).length, rare = spots.filter((s) => s.l === 1).length;
  const winter = [12, 1, 2].includes(Number(new Date().toLocaleString("en", { timeZone: "Europe/Kyiv", month: "numeric" })));
  return (
    <main>
      {deleted && <p className="notice ok" role="status" style={{ margin: 0, borderRadius: 0 }}>Твої дані видалено повністю.</p>}
      <Street spots={spots} fields={FIELDS} winter={winter}>
        <h1>Стукай туди, де <em>світиться</em></h1>
        <p className="lead">{active.length ? <>Ти надсилаєш відгук за відгуком, а у відповідь тиша. Тут кожне вікно це справжня вакансія з Djinni, і світиться там, де відповідають: зараз <b className="nowrap">{num(active.length)} з {num(spots.length)}</b>.</> : "Ти надсилаєш відгук за відгуком, а у відповідь тиша. Додай резюме, і покажемо вакансії, де рекрутер відповідає."}</p>
        <div className="row"><Link className="btn big" href={start}>{cta}</Link><a className="btn quiet" href="#check">Перевірити одну вакансію</a></div>
        {!user && <p className="gratis">{o.open ? "Звіт, вакансії і 3 відгуки безкоштовно." : "Безкоштовно, картка не потрібна."}</p>}
      </Street>

      <section className="porch" id="check">
        <div className="wrap two">
          <div><h2>Спершу подзвони в домофон</h2><p className="lead">Є вакансія на прикметі? Встав посилання, і ми скажемо, чи там узагалі відчиняють, скільки людей уже під дверима і що насторожує. Без реєстрації.</p></div>
          <div className="us" aria-hidden="true"><Walker winter={winter} /><Cat size={50} /></div>
          <CheckVacancy examples={examples.slice(1).map((s) => ({ t: s.t, c: s.c, u: s.u }))} sample={sample} guest={!user} />
        </div>
      </section>

      <section className="hall">
        <div className="wrap">
          <h2>Справа не в тобі</h2>
          <div className="hall-words">
            {known > 20 && <p className="lead">Djinni показує, як часто відповідають, у {num(known)} вакансіях. У {num(rare)} з них відповідають рідко. Тобто {Math.round((rare / known) * 100)}% дверей тут відчиняються рідко, хоч би який гарний лист під них підсунути.</p>}
            <blockquote><p>«Коли не відповідають на відгуки та навіть не читають їх, навіть якщо вакансія свіжа»</p><footer>Front-end Developer про те, що дратує в пошуку роботи. <a href="https://dou.ua/lenta/articles/what-annoys-IT-people-while-looking-for-work/" target="_blank" rel="noopener noreferrer">Опитування DOU, 2022</a></footer></blockquote>
          </div>
          <Stairwell />
        </div>
      </section>

      <section className="table">
        <div className="wrap">
          <h2>Жодного вигаданого слова</h2>
          <p className="lead">Кожне речення про тебе тримається на рядку з твого резюме. Торкнись підкресленого, щоб побачити, звідки воно. А чого немає, те викреслюємо, навіть якщо вакансія дуже просить.</p>
          <Proof />
        </div>
      </section>

      <section className="keys" id="price"><div className="wrap"><h2>Візьми свій ключ</h2><Prices start={start} cta={cta} /></div></section>

      <section className="board">
        <div className="wrap">
          <h2>Дошка оголошень</h2>
          <div className="pins">
            <Missing start={start} />
            <Founder />
            <Notice q="Ви кадрова агенція?"><p>Ні. Ми не влаштовуємо на роботу, не беремо за це грошей і не обіцяємо офер. Усі вакансії відкриті на Djinni безкоштовно, подаватися можна і без нас. Підписка це програма, яка готує тексти відгуків.</p></Notice>
            <Notice q="Звідки ви знаєте, де світиться?"><p>Djinni показує на сторінці вакансії, як часто там відповідають і коли відповідали востаннє. Ми збираємо це щодня, а де даних немає, малюємо жалюзі. <Link href="/how">Як саме рахуємо</Link></p></Notice>
            <Notice q="Чим це краще за ChatGPT?"><p>ChatGPT напише лист, але не знає, де відповідають, і легко додасть досвід, якого в тебе немає. Тут спершу видно, чи варто стукати, а кожне речення прив’язане до твого факту.</p></Notice>
            <Notice q="Ви подаєтеся замість мене?"><p>Ні. Ми показуємо, куди варто, і готуємо текст, а надсилаєш ти. Рекрутер бачить живу людину, а ти точно знаєш, що відправлено.</p></Notice>
            {o.renews && <Notice q="Спишете гроші без попередження?"><p>Ні. Безкоштовна частина не просить картку. Якщо оформиш місячну підписку, за три дні до кожного списання прийде нагадування, а вимкнути її можна одним дотиком. Три місяці це один платіж без продовження.</p></Notice>}
            {o.open && <Notice q="А якщо не підійде?"><p>Протягом {REFUND_DAYS} днів після першої оплати повернемо всю суму, пояснювати нічого не треба. <Link href="/refund">Умови повернення</Link></p></Notice>}
            <Notice q="Хто побачить моє резюме?"><p>Роботодавці його не бачать, і ми не продаємо дані. Текст читає AI-модель Claude, щоб виписати досвід. <Link href="/privacy">Хто і що бачить</Link></p></Notice>
            <Notice q="А якщо я не розробник?"><p>Підійде, якщо працюєш за комп’ютером: тестування, дизайн, аналітика, маркетинг, менеджмент, підтримка, продажі. Найбільший будинок на вулиці в розробників, у дизайнерів поки маленька хатинка, і ми цього не ховаємо.</p></Notice>
          </div>
        </div>
      </section>

      <section className="dawn">
        <div className="wrap">
          <h2>Офер ми не обіцяємо</h2>
          <p className="lead">Обіцяємо не водити тебе до темних вікон. А кота якось зловимо разом.</p>
          <Link className="btn big" href={start}>{cta}</Link>
        </div>
        <Roofs /><div className="us" aria-hidden="true"><Walker winter={winter} /><Cat size={50} /></div>
      </section>
    </main>
  );
}
