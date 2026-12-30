import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Submit } from "@/components/client";
import { Backdrop } from "@/components/landing";
import { Notice } from "@/components/notice";
import { currentUser } from "@/lib/auth";
import { market } from "@/lib/market";
import { signIn } from "../../actions";

export const metadata: Metadata = { title: "Вхід" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUser()) redirect("/app");
  const { error } = await searchParams;
  const contact = process.env.SUPPORT_CONTACT;
  const spots = (await market(500)).map(({ id, l }) => ({ id, l }));
  return (
    <main className="gate"><section>
      <h1>Вхід</h1>
      <Notice error={error} />
      <form action={signIn}>
        <label htmlFor="email">Пошта</label>
        <input id="email" name="email" type="email" required autoComplete="email" />
        <label htmlFor="password">Пароль</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" />
        <Submit busy="Входимо…">Увійти</Submit>
      </form>
      <p>Ще немає акаунта? <Link href="/register">Зареєструйся</Link></p>
      <p className="muted small">Не пам’ятаєш пароль? {contact ? `Напиши нам: ${contact}, надішлемо посилання для нового.` : "Попроси посилання для нового в людини, яка тебе запросила."}</p>
    </section><aside><Backdrop spots={spots} /><p>Поки тебе не було, вакансії оновилися</p></aside></main>
  );
}
