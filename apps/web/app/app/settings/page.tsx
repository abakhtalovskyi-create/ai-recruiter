import type { Metadata } from "next";
import Link from "next/link";
import { linkToken } from "@air/db";
import { Contact } from "@/components/offer";
import { Submit } from "@/components/client";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { myAccess, paidUntil } from "@/lib/pay";
import { longDay } from "@/lib/ui";
import { deleteMe, newPassword, stopTelegram } from "../../actions";

export const metadata: Metadata = { title: "Налаштування" };
const DONE = { password: "Пароль змінено. На інших пристроях доведеться увійти знову.", telegram: "Telegram відключено." };

export default async function Settings({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const user = await requireUser();
  const { done, error } = await searchParams;
  const [tg] = await sql`select telegram_chat_id from profiles where user_id = ${user.id}`;
  const a = await myAccess(user.id);
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  return (
    <div className="page slim">
      <Flash text={error ? errorText(error) : !!done && DONE[done as keyof typeof DONE]} bad={!!error} />
      <div className="head"><div><h1>Налаштування</h1><p className="muted">{user.email}</p></div></div>
      <div className="lines">
        <section className="line"><span><b>Telegram</b><p className="muted">{tg?.telegram_chat_id ? (a.plan === "free" ? "Підключено. Щопонеділка надходить до п’яти найкращих вакансій." : "Підключено. О 9:00 за Києвом надходять нові вакансії, а також нагадування про заявки.") : bot && secret ? "Нові вакансії і нагадування про заявки просто в месенджері." : "Бот ще не запущено. Коли з’явиться, його можна буде підключити тут."}</p></span>
          {tg?.telegram_chat_id ? <form action={stopTelegram}><button className="btn ghost sm">Відключити</button></form> : bot && secret ? <a className="btn sm" href={`https://t.me/${bot}?start=${linkToken(user.id, secret)}`} target="_blank" rel="noopener noreferrer">Підключити</a> : null}</section>
        <section className="line"><span><b>Підписка</b><p className="muted">{a.plan === "beta" ? "Поки триває тестування, усе відкрито безкоштовно." : a.plan === "paid" ? (a.sub?.status === "active" && a.sub.nextChargeAt ? `Продовжиться ${longDay(a.sub.nextChargeAt)}.` : `Діє до ${paidUntil(a)}, далі нічого не спишеться.`) : `Безкоштовна частина, відгуків лишилося ${a.freeLeft} з 3.`}</p></span><Link className="btn ghost sm" href="/app/billing">{a.plan === "paid" ? "Керувати" : "Подивитися"}</Link></section>
        <section className="line"><span><b>Мої дані</b><p className="muted">Усе, що ми про тебе зберігаємо, одним файлом JSON.</p></span><a className="btn ghost sm" href="/api/me/export">Завантажити</a></section>
      </div>

      <form action={newPassword} className="part">
        <h2>Змінити пароль</h2><p className="muted">На інших пристроях доведеться увійти знову.</p>
        <div className="grid2">
          <div><label htmlFor="current" style={{ marginTop: 0 }}>Поточний пароль</label><input id="current" name="current" type="password" required autoComplete="current-password" /></div>
          <div><label htmlFor="password" style={{ marginTop: 0 }}>Новий пароль</label><input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" /></div>
        </div>
        <div style={{ marginTop: 16 }}><Submit className="btn ghost">Змінити пароль</Submit></div>
      </form>

      <section className="part">
        <h2>Видалити акаунт</h2>
        <details>
          <summary>Видалити акаунт і всі дані</summary>
          <form action={deleteMe}>
            <p style={{ marginTop: 12 }}>Зникнуть резюме, профіль, факти, заявки й тексти. Відновити не вийде.{a.plan === "paid" && a.until && <> <b>Оплачений доступ до {paidUntil(a)} згорить{a.sub?.status === "active" && ", а продовження ми вимкнемо"}.</b> Якщо хочеш повернути гроші, спершу зроби це в розділі <Link href="/app/billing">«Підписка»</Link>.</>}</p>
            <label htmlFor="confirm">Щоб підтвердити, введи ВИДАЛИТИ</label>
            <input id="confirm" name="confirm" type="text" required autoComplete="off" />
            <div style={{ marginTop: 14 }}><Submit className="btn danger" busy="Видаляємо…">Видалити все</Submit></div>
          </form>
        </details>
      </section>
      <Contact />
    </div>
  );
}
