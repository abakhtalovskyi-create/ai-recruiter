import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignIn } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Вхід" };

export default async function Login() {
  if (await currentUser()) redirect("/app");
  return (
    <main className="gate"><section>
      <h1>Вхід</h1>
      <SignIn />
      <p>Ще немає акаунта? <Link href="/register">Зареєструйся</Link></p>
    </section><Doorstep note="О, це знову ти. Поки тебе не було, світло в деяких вікнах змінилося" /></main>
  );
}
