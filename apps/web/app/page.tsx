import Link from "next/link";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  return (
    <>
      {deleted && <p className="notice ok">Твої дані видалено повністю.</p>}
      <h1>Подавайся туди, де тобі справді відповідять</h1>
      <p className="muted">
        На типову вакансію на Djinni приходить близько 66 відгуків, а половина рекрутерів майже не відповідає.
        Ми щодня читаємо вакансії, рахуємо конкуренцію і показуємо, куди варто подаватися саме тобі.
      </p>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Безкоштовна діагностика за 5 хвилин</h2>
        <ol>
          <li>Завантаж резюме (PDF або DOCX).</li>
          <li>Перевір факти, які ми з нього взяли. Ми нічого не вигадуємо.</li>
          <li>Отримай звіт: скільки вакансій тобі підходить, з яких почати і що найбільше розширить вибір.</li>
        </ol>
        <Link className="btn" href="/login">Почати</Link>
        <p className="muted"><Link href="/privacy">Як ми обробляємо дані</Link></p>
      </div>
    </>
  );
}
