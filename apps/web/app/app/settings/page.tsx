import type { Metadata } from "next";
import Link from "next/link";
import { accessUntil, linkToken } from "@air/db";
import { Submit } from "@/components/client";
import { Notice } from "@/components/notice";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { fullDay } from "@/lib/ui";
import { deleteMe, logout, newPassword, stopTelegram } from "../../actions";

export const metadata: Metadata = { title: "Налаштування" };
const DONE = { password: "Пароль змінено. На інших пристроях доведеться увійти знову.", telegram: "Telegram відключено." };

export default async function Settings({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const user = await requireUser();
  const { done, error } = await searchParams;
  const [tg] = await sql`select telegram_chat_id from profiles where user_id = ${user.id}`;
  const until = await accessUntil(sql, user.id);
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  return (
    <>
      <div className="between">
        <div><h1>Налаштування</h1><p className="muted">{user.email}</p></div>
        <form action={logout}><button className="btn ghost">Вийти</button></form>
      </div>
      <Notice error={error} ok={!!done && DONE[done as keyof typeof DONE]} />

      <section className="card">
        <h2>Telegram</h2>
        {tg?.telegram_chat_id ? (
          <><p>Підключено. Щоранку о 9:00 за Києвом надходять нові вакансії, а також нагадування про заявки.</p><form action={stopTelegram}><button className="btn ghost">Відключити</button></form></>
        ) : bot && secret ? (
          <><p className="muted">Щоранку кілька нових вакансій і нагадування про заявки.</p><a className="btn" href={`https://t.me/${bot}?start=${linkToken(user.id, secret)}`} target="_blank" rel="noopener noreferrer">Підключити Telegram</a></>
        ) : <p className="muted">Бот ще не запущено. Коли зʼявиться, його можна буде підключити тут.</p>}
      </section>

      <section className="card">
        <h2>Доступ</h2>
        <p>{until && until > new Date() ? `Оплачено до ${fullDay(until)}.` : "Платних періодів зараз немає."} <Link href="/app/billing">Тарифи й оплата</Link></p>
      </section>

      <form action={newPassword} className="card">
        <h2>Змінити пароль</h2>
        <div className="grid2">
          <div><label htmlFor="current">Поточний пароль</label><input id="current" name="current" type="password" required autoComplete="current-password" /></div>
          <div><label htmlFor="password">Новий пароль</label><input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" /></div>
        </div>
        <Submit>Змінити пароль</Submit>
      </form>

      <section className="card">
        <h2>Мої дані</h2>
        <p><a href="/api/me/export">Завантажити все, що ми про тебе зберігаємо</a> (файл JSON).</p>
        <details>
          <summary>Видалити акаунт і всі дані</summary>
          <form action={deleteMe}>
            <p style={{ marginTop: 12 }}>Зникнуть резюме, профіль, факти, заявки й тексти. Відновити не вийде.</p>
            <label htmlFor="confirm">Щоб підтвердити, введи ВИДАЛИТИ</label>
            <input id="confirm" name="confirm" type="text" required autoComplete="off" />
            <Submit className="btn danger" busy="Видаляємо…">Видалити все</Submit>
          </form>
        </details>
      </section>
    </>
  );
}
