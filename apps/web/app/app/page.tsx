import Link from "next/link";
import { logout, uploadCv } from "../actions";
import { requireUser } from "@/lib/auth";
import { linkToken } from "@air/db";
import { sql } from "@/lib/db";

const ERR: Record<string, string> = {
  nofile: "Обери файл резюме.",
  big: "Файл завеликий, максимум 8 МБ.",
  consent: "Потрібна згода на обробку резюме.",
  extract: "Не вдалося розібрати резюме автоматично. Ми подивимося вручну і напишемо тобі.",
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string; msg?: string; cv?: string }> }) {
  const user = await requireUser();
  const { error, msg, cv } = await searchParams;
  const [last] = await sql`select file_name, status, created_at from cv_uploads where user_id = ${user.id} order by created_at desc limit 1`;
  const [facts] = await sql<{ n: number; ok: number }[]>`select count(*)::int as n, count(*) filter (where confirmed)::int as ok from facts where user_id = ${user.id}`;
  const hasProfile = (facts?.n ?? 0) > 0;
  const [tgRow] = await sql`select telegram_chat_id from profiles where user_id = ${user.id}`;
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  const tgLink = bot && secret ? `https://t.me/${bot}?start=${linkToken(user.id, secret)}` : null;

  return (
    <>
      <h1>Мій кабінет</h1>
      <p className="muted">{user.email}</p>
      {error && <p className="notice error">{error === "read" ? msg : ERR[error] ?? "Щось пішло не так."}</p>}
      {cv === "queued" && <p className="notice ok">Резюме отримали. Розберемо його і підготуємо звіт протягом дня.</p>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>1. Резюме</h2>
        {last && <p>Останнє: <b>{last.file_name}</b>, {new Date(last.created_at).toLocaleDateString("uk-UA")}. Статус: {statusText(last.status)}.</p>}
        <form action={uploadCv}>
          <input type="file" name="cv" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" required />
          <label className="inline">
            <input type="checkbox" name="consent" required />
            <span>Погоджуюся, що моє резюме обробляють лише для підбору вакансій і звіту. Я можу видалити всі дані будь-коли. <a href="/privacy" target="_blank">Деталі</a></span>
          </label>
          <button className="btn" type="submit">{last ? "Завантажити нове" : "Завантажити"}</button>
        </form>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>2. Профіль і факти</h2>
        {hasProfile
          ? <p>Підтверджено {facts!.ok} з {facts!.n} фактів. <Link href="/app/profile">Перевірити профіль</Link></p>
          : <p className="muted">Зʼявиться після розбору резюме.</p>}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>3. Діагностика</h2>
        {hasProfile ? <Link className="btn" href="/app/report">Відкрити звіт</Link> : <p className="muted">Спершу резюме і профіль.</p>}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>4. Вакансії щоранку в Telegram</h2>
        {tgRow?.telegram_chat_id
          ? <p>Підключено. Щоранку о 9:00 бот надсилає кілька нових вакансій під тебе. Вимкнути: команда /stop у боті.</p>
          : !hasProfile ? <p className="muted">Після підтвердження фактів.</p>
          : tgLink ? <a className="btn" href={tgLink}>Підключити Telegram</a>
          : <p className="muted">Скоро.</p>}
      </section>

      <p><Link href="/app/applications">Мої заявки</Link> · <Link href="/app/billing">Оплата</Link></p>
      <form action={logout}><button className="btn ghost" type="submit">Вийти</button></form>
    </>
  );
}

function statusText(s: string) {
  return ({ uploaded: "завантажено", parsed: "чекає на розбір", extracted: "розібрано, перевір факти", confirmed: "підтверджено", failed: "помилка розбору" } as Record<string, string>)[s] ?? s;
}
