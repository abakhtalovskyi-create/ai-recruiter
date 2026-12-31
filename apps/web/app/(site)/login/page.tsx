import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignIn } from "@/components/gate";
import { Backdrop } from "@/components/landing";
import { currentUser } from "@/lib/auth";
import { market } from "@/lib/market";

export const metadata: Metadata = { title: "Вхід" };

export default async function Login() {
  if (await currentUser()) redirect("/app");
  const spots = (await market(500)).map(({ id, l }) => ({ id, l }));
  return (
    <main className="gate"><section>
      <h1>Вхід</h1>
      <SignIn />
      <p>Ще немає акаунта? <Link href="/register">Зареєструйся</Link></p>
    </section><aside><Backdrop spots={spots} /><p>Поки тебе не було, вакансії оновилися</p></aside></main>
  );
}
