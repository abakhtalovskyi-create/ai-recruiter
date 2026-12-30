import Link from "next/link";
import { PLANS, TRIAL_DAYS } from "@air/db";
import { currentUser } from "@/lib/auth";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const start = (await currentUser()) ? "/app" : "/register";
  return (
    <>
      {deleted && <p className="notice ok" role="status">Твої дані видалено повністю.</p>}
      <section className="hero">
        <div>
          <h1>Подавайся туди, де тобі справді відповідять</h1>
          <p className="lead">
            Ми щодня читаємо вакансії, дивимося, скільки людей уже відгукнулося і чи відповідає рекрутер,
            і показуємо ті, що підходять саме тобі.
          </p>
          <div className="row">
            <Link className="btn" href={start}>Отримати безкоштовну діагностику</Link>
            <span className="muted small">5 хвилин, потрібне лише резюме</span>
          </div>
        </div>
        <article className="card sample" aria-label="Приклад вакансії в добірці">
          <p className="muted small">Приклад із добірки</p>
          <div className="job">
            <div className="score hi">86<small>збіг</small></div>
            <div className="body">
              <h2>Python Developer</h2>
              <p className="muted">Продуктова компанія · віддалено</p>
              <div className="tags"><span className="tag ok">рекрутер відповідає активно</span><span className="tag">24 відгуки</span><span className="tag">$2 500–3 200 на місяць</span></div>
              <p><b>Є в тебе:</b> Python, Django, PostgreSQL</p>
              <p><b>Бракує:</b> Kubernetes</p>
            </div>
          </div>
        </article>
      </section>

      <section className="section">
        <h2>Чому масова розсилка не працює</h2>
        <div className="stats">
          <div><b>66</b><span>відгуків отримує типова вакансія</span></div>
          <div><b>53%</b><span>рекрутерів рідко відповідають</span></div>
          <div><b>12%</b><span>вакансій показують зарплату</span></div>
        </div>
        <p className="muted small">Наш замір 628 вакансій на українському ринку, грудень 2026.</p>
      </section>

      <section className="section">
        <h2>Як це працює</h2>
        <ol className="steps">
          <li><div><h3 style={{ margin: 0 }}>Завантаж резюме</h3><p className="muted">PDF, DOCX або TXT. Ми виписуємо з нього факти і показуємо, з якого рядка взяли кожен.</p></div></li>
          <li><div><h3 style={{ margin: 0 }}>Підтверди, що правда</h3><p className="muted">У твої відгуки потрапляє лише підтверджене тобою. Ми нічого не дописуємо.</p></div></li>
          <li><div><h3 style={{ margin: 0 }}>Отримай звіт і добірку</h3><p className="muted">Скільки вакансій тобі підходить, з яких почати і що найбільше розширить вибір. Далі щоранку кілька нових у Telegram.</p></div></li>
          <li><div><h3 style={{ margin: 0 }}>Подавайся з готовим текстом</h3><p className="muted">Відгук під конкретну вакансію, трекер заявок, нагадування і підготовка до інтервʼю.</p></div></li>
        </ol>
      </section>

      <section className="section">
        <h2>Скільки коштує</h2>
        <div className="cols">
          <div className="card"><h3 style={{ marginTop: 0 }}>Діагностика</h3><p className="price">Безкоштовно</p><p className="muted">Звіт, список вакансій і трекер завжди безкоштовні. Перші {TRIAL_DAYS} днів безкоштовні також щоденні добірки й тексти відгуків.</p></div>
          {Object.entries(PLANS).map(([k, p]) => (
            <div key={k} className="card"><h3 style={{ marginTop: 0 }}>{p.name}</h3><p className="price">₴{p.uah}</p><p className="muted">За {p.days} днів. Разова оплата, без автоматичних списань.</p></div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Питання</h2>
        <div className="stack">
          <details><summary>Ви подаєтеся на вакансії замість мене?</summary><p>Ні. Ми готуємо текст і показуємо, куди варто податися, а надсилаєш ти. Так рекрутер бачить живу людину, а ти знаєш, що саме відправлено.</p></details>
          <details><summary>Чи побачить моє резюме роботодавець?</summary><p>Ні. Ми не передаємо резюме роботодавцям і не продаємо дані. <Link href="/privacy">Як ми обробляємо дані</Link></p></details>
          <details><summary>Кому це підходить?</summary><p>Тим, хто працює за компʼютером: розробка, тестування, дизайн, аналітика, маркетинг, менеджмент, підтримка, продажі.</p></details>
        </div>
      </section>
    </>
  );
}
