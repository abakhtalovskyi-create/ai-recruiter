import Link from "next/link";
import { REFUND_DAYS } from "@air/db";
import { CheckVacancy, Hero, Proof } from "@/components/landing";
import { Founder, Prices } from "@/components/offer";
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
  return (
    <main>
      {deleted && <p className="notice ok" role="status" style={{ margin: 0, borderRadius: 0 }}>Твої дані видалено повністю.</p>}
      <Hero spots={spots} fields={FIELDS} start={start}>
        <h1>Подавайся туди, де відповідають</h1>
        <p className="lead">{active.length ? `З ${num(spots.length)} відкритих вакансій на Djinni рекрутери активно відповідають у ${num(active.length)}. Додай резюме, і покажемо, які з них твої.` : "Додай резюме, і покажемо вакансії, які тобі підходять і де рекрутер відповідає."}</p>
        <div className="row"><Link className="btn big" href={start}>{cta}</Link><a className="btn quiet" href="#check">Перевірити одну вакансію</a></div>
        {!user && <p className="under">{o.open ? "Звіт, вакансії і 3 відгуки безкоштовно. Далі від 300 ₴ на місяць, якщо захочеш." : "Безкоштовно, картка не потрібна."}</p>}
      </Hero>

      <section className="band" id="check">
        <div className="wrap two">
          <div><h2>Чи варто сюди подаватися?</h2><p className="lead muted">Встав посилання з Djinni. Скажемо, чи відповідає рекрутер, скільки людей у черзі й на що звернути увагу. Без реєстрації.</p></div>
          <CheckVacancy examples={examples.slice(1).map((s) => ({ t: s.t, c: s.c, u: s.u }))} sample={sample} guest={!user} />
        </div>
      </section>

      <section className="band ink">
        <div className="wrap">
          <h2 style={{ maxWidth: "15em" }}>У відгуку лише те, що є в твоєму резюме</h2>
          <p className="lead" style={{ color: "#cfc6d3" }}>Кожне речення про тебе тримається на факті, який ти підтверджуєш. Обери речення, щоб побачити рядок, з якого воно взялося.</p>
          <Proof />
        </div>
      </section>

      <section className="band" id="price"><div className="wrap"><h2>Скільки це коштує</h2><Prices start={start} cta={cta} /></div></section>

      <section className="band paper">
        <div className="wrap two qa">
          <div><h2>Запитують найчастіше</h2><Founder /></div>
          <div>
            <details><summary>Ви кадрова агенція?</summary><p>Ні. Ми не влаштовуємо на роботу, не беремо за це грошей і не обіцяємо офер. Усі вакансії відкриті на Djinni безкоштовно, подаватися можна і без нас. Підписка це програма, яка готує тексти відгуків.</p></details>
            <details><summary>Звідки ви знаєте, що рекрутер відповідає?</summary><p>Djinni показує це на сторінці вакансії разом із датою останньої відповіді. Ми збираємо дані щодня, а де їх немає, так і пишемо. <Link href="/how">Як саме рахуємо</Link></p></details>
            <details><summary>Чим це краще за ChatGPT?</summary><p>ChatGPT напише лист, але не знає, де відповідають, і легко додасть досвід, якого в тебе немає. Тут спершу видно, чи варто подаватися, а кожне речення прив’язане до твого факту.</p></details>
            <details><summary>Ви подаєтеся замість мене?</summary><p>Ні. Ми показуємо, куди варто, і готуємо текст, а надсилаєш ти. Рекрутер бачить живу людину, а ти точно знаєш, що відправлено.</p></details>
            {o.renews && <details><summary>Чи спишете ви гроші без попередження?</summary><p>Ні. Безкоштовна частина не просить картку. Якщо оформиш місячну підписку, за три дні до кожного списання прийде нагадування, а вимкнути її можна одним дотиком. Три місяці це один платіж без продовження.</p></details>}
            {o.open && <details><summary>А якщо не підійде?</summary><p>Протягом {REFUND_DAYS} днів після першої оплати повернемо всю суму, пояснювати нічого не треба. <Link href="/refund">Умови повернення</Link></p></details>}
            <details><summary>Хто побачить моє резюме?</summary><p>Роботодавці його не бачать, і ми не продаємо дані. Текст читає AI-модель Claude, щоб виписати досвід. <Link href="/privacy">Хто і що бачить</Link></p></details>
            <details><summary>Мені підійде, якщо я не розробник?</summary><p>Так, якщо працюєш за комп’ютером: тестування, дизайн, аналітика, маркетинг, менеджмент, підтримка, продажі. Вакансій для розробників більше, для дизайну поки менше, і це видно на картинці вгорі.</p></details>
          </div>
        </div>
      </section>
    </main>
  );
}
