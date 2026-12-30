import Link from "next/link";
import { ON_SALE, PLANS, TRIAL_DAYS } from "@air/db";
import { CheckVacancy, Hero, Proof } from "@/components/landing";
import { currentUser } from "@/lib/auth";
import { FIELDS, market } from "@/lib/market";

const Days = ({ past, end }: { past: number; end?: boolean }) => <div className="days" aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} className={end && i === past ? "end" : i < past ? "past" : ""} />)}</div>;

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [{ deleted }, user, spots] = await Promise.all([searchParams, currentUser(), market()]);
  const start = user ? "/app" : "/register", cta = user ? "До мого кабінету" : "Знайти мої вакансії";
  const pick = (l: number, ok: (a: number) => boolean) => spots.find((s) => s.l === l && s.t.length < 34 && s.a != null && ok(s.a));
  const examples = [pick(3, (a) => a > 3 && a < 40), pick(1, (a) => a > 60), pick(2, () => true)].flatMap((s) => (s ? [{ t: s.t, c: s.c, u: s.u }] : []));
  return (
    <main>
      {deleted && <p className="notice ok" role="status" style={{ margin: 0, borderRadius: 0 }}>Твої дані видалено повністю.</p>}
      <Hero spots={spots} fields={FIELDS} start={start}>
        <h1>Подавайся туди, де відповідають</h1>
        <p className="lead">Одна крапка дорівнює одній відкритій вакансії з Djinni. Зелені активно відповідають на відгуки. Завантаж резюме, і ми покажемо, які з них твої.</p>
        <div className="row"><Link className="btn" href={start}>{cta}</Link><a className="btn quiet" href="#check">Перевірити одну вакансію</a></div>
      </Hero>

      <section className="band" id="check">
        <div className="wrap two">
          <div><h2>Чи варто сюди подаватися?</h2><p className="lead muted">Встав посилання з Djinni. Скажемо, чи відповідає рекрутер, скільки людей у черзі й на що звернути увагу. Без реєстрації.</p></div>
          <CheckVacancy examples={examples} />
        </div>
      </section>

      <section className="band ink">
        <div className="wrap">
          <h2 style={{ maxWidth: "15em" }}>У відгуку лише те, що є в твоєму резюме</h2>
          <p className="lead" style={{ color: "#cfc6d3" }}>Кожне речення про тебе тримається на факті, який ти підтверджуєш. Обери речення, щоб побачити рядок, з якого воно взялося.</p>
          <Proof />
        </div>
      </section>

      <section className="band paper">
        <div className="wrap two">
          <div><h2>Тиша теж щось означає</h2><p className="lead muted">Трекер рахує дні після відгуку. На сьомий підкаже написати ще раз і дасть готовий текст. Через три тижні закриє заявку, щоб вона не висіла в голові. Щоранку о 9:00 нові вакансії приходять у Telegram.</p></div>
          <div>
            <p className="muted small">Приклад трекера</p>
            <div className="wait"><span><b>Backend Developer</b><br /><span className="muted small">Продуктова компанія, 3 дні</span></span><span className="tag">чекаємо</span><Days past={3} /></div>
            <div className="wait"><span><b>Python Engineer</b><br /><span className="muted small">Фінтех, відповіли на 5-й день</span></span><span className="tag ok">інтерв’ю в четвер</span><Days past={5} end /></div>
            <div className="wait"><span><b>Django Developer</b><br /><span className="muted small">Агенція, 8 днів</span></span><span className="tag warn">час нагадати про себе</span><Days past={8} /></div>
            <div className="wait"><span><b>Data Engineer</b><br /><span className="muted small">Аутсорс, 21 день</span></span><span className="tag">закрито, йдемо далі</span><Days past={21} /></div>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2 style={{ marginBottom: "clamp(28px,4vw,56px)" }}>Скільки це коштує</h2>
          <div className="price"><b>₴0</b><div><h3>Діагностика і вакансії</h3><p>Звіт про твій ринок, список вакансій із поясненнями і трекер заявок залишаються безкоштовними назавжди. Перші {TRIAL_DAYS} днів сюди входять і тексти відгуків.</p></div><Link className="btn" href={start}>{user ? "Відкрити" : "Почати"}</Link></div>
          {ON_SALE.map((k) => PLANS[k]).map((p) => (
            <div key={p.name} className="price"><b>₴{p.uah}</b><div><h3>{p.name}</h3><p>Тексти відгуків під кожну вакансію і добірка в Telegram щоранку, {p.days} днів.</p></div><span className="muted small">разова оплата,<br />без автосписань</span></div>
          ))}
        </div>
      </section>

      <section className="band paper">
        <div className="wrap two qa">
          <h2>Запитують найчастіше</h2>
          <div>
            <details><summary>Ви подаєтеся замість мене?</summary><p>Ні. Ми показуємо, куди варто, і готуємо текст, а надсилаєш ти. Рекрутер бачить живу людину, а ти точно знаєш, що відправлено.</p></details>
            <details><summary>Звідки ви знаєте, що рекрутер відповідає?</summary><p>Djinni показує на сторінці вакансії активність відповідей і дату останньої. Ми збираємо це двічі на день. Якщо даних немає, так і пишемо.</p></details>
            <details><summary>Хто побачить моє резюме?</summary><p>Роботодавці його не бачать, і ми не продаємо дані. Текст резюме обробляє модель Claude. <Link href="/privacy">Детально про дані</Link></p></details>
            <details><summary>Мені підійде, якщо я не розробник?</summary><p>Так, якщо працюєш за комп’ютером: тестування, дизайн, аналітика, маркетинг, менеджмент, підтримка, продажі.</p></details>
          </div>
        </div>
      </section>

      <section className="last">
        <div className="wrap"><h2>Твої зелені крапки вже тут</h2><Link className="btn" href={start}>{cta}</Link></div>
      </section>
    </main>
  );
}
