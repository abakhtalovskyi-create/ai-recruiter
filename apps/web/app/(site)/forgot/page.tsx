import type { Metadata } from "next";
import Link from "next/link";
import { mailOn } from "@air/db";
import { Forgot } from "@/components/gate";
import { Backdrop } from "@/components/landing";
import { Reach, support } from "@/components/offer";
import { market } from "@/lib/market";

export const metadata: Metadata = { title: "Забутий пароль", robots: { index: false } };

export default async function ForgotPage() {
  const spots = (await market(500)).map(({ id, l }) => ({ id, l }));
  return (
    <main className="gate"><section>
      <h1>Забули пароль?</h1>
      {mailOn() ? <><p className="muted">Надішлемо посилання, за яким можна задати новий.</p><Forgot /></>
        : <p>{support().any ? <>Напиши на <Reach /> з пошти, на яку зареєстровано акаунт, і ми надішлемо посилання для нового пароля.</> : "Відновлення пароля листом ще не підключено."}</p>}
      <p><Link href="/login">До входу</Link></p>
    </section><aside><Backdrop spots={spots} /><p>Новий пароль, і знову до вакансій</p></aside></main>
  );
}
