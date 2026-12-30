import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Submit } from "@/components/client";
import { Backdrop } from "@/components/landing";
import { Notice } from "@/components/notice";
import { currentUser } from "@/lib/auth";
import { market } from "@/lib/market";
import { signUp } from "../../actions";

export const metadata: Metadata = { title: "Реєстрація" };

export default async function Register({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUser()) redirect("/app");
  const { error } = await searchParams;
  const spots = (await market(500)).map(({ id, l }) => ({ id, l }));
  return (
    <main className="gate"><section>
      <h1>Створити акаунт</h1>
      <p className="muted">Діагностика безкоштовна, картка не потрібна.</p>
      <Notice error={error} />
      <form action={signUp}>
        <label htmlFor="email">Пошта</label>
        <input id="email" name="email" type="email" required autoComplete="email" />
        <label htmlFor="password">Пароль</label>
        <input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" aria-describedby="pw" />
        <p id="pw" className="hint">Щонайменше 8 символів.</p>
        <Submit busy="Створюємо…">Зареєструватися</Submit>
      </form>
      <p>Уже є акаунт? <Link href="/login">Увійди</Link></p>
      <p className="muted small">Реєструючись, ти погоджуєшся з тим, <Link href="/privacy">як ми обробляємо дані</Link>.</p>
    </section><aside><Backdrop spots={spots} /><p>Зелені відповідають. Подивимось, які з них твої</p></aside></main>
  );
}
