import type { Metadata } from "next";
import Link from "next/link";
import { mailOn } from "@air/db";
import { Forgot } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { Reach, support } from "@/components/offer";

export const metadata: Metadata = { title: "Забутий пароль", robots: { index: false } };

export default async function ForgotPage() {
  return (
    <main className="gate"><section>
      <h1>Забули пароль?</h1>
      {mailOn() ? <><p className="muted">Надішлемо посилання, за яким можна задати новий.</p><Forgot /></>
        : <p>{support().any ? <>Напиши на <Reach /> з пошти, на яку зареєстровано акаунт, і ми надішлемо посилання для нового пароля.</> : "Відновлення пароля листом ще не підключено."}</p>}
      <p><Link href="/login">До входу</Link></p>
    </section><Doorstep note="Ключ загубився? Буває. Зробимо новий" /></main>
  );
}
