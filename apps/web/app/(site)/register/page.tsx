import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUp } from "@/components/gate";
import { Backdrop } from "@/components/landing";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { market } from "@/lib/market";

export const metadata: Metadata = { title: "Реєстрація" };

export default async function Register({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  if (await currentUser()) redirect("/app");
  const { job } = await searchParams, [about] = job ? await sql`select id, title from jobs where id = ${String(job)}` : [];
  const spots = (await market(500)).map(({ id, l }) => ({ id, l }));
  return (
    <main className="gate"><section>
      <h1>{about ? "Перевіримо, чи підходиш" : "Створити акаунт"}</h1>
      <p className="muted">{about ? `Створи акаунт, додай резюме, і покажемо збіг із «${about.title}». ` : "Звіт, вакансії і 3 відгуки безкоштовно. "}Картка не потрібна.</p>
      <SignUp job={about?.id as string | undefined} />
      <p>Уже є акаунт? <Link href="/login">Увійди</Link></p>
      <p className="muted small">Реєструючись, ти приймаєш <Link href="/terms">умови</Link>. Що робимо з даними, описано <Link href="/privacy">тут</Link>.</p>
    </section><aside><Backdrop spots={spots} /><p>Зелені відповідають. Подивимось, які з них твої</p></aside></main>
  );
}
