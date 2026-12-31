import type { Metadata } from "next";
import Link from "next/link";
import { resetValid } from "@air/db";
import { Submit } from "@/components/client";
import { Password } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { Notice } from "@/components/notice";
import { sql } from "@/lib/db";
import { resetPassword } from "../../actions";

export const metadata: Metadata = { title: "Новий пароль", robots: { index: false }, referrer: "no-referrer" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  const ok = !!token && (await resetValid(sql, token));
  return (
    <main className="gate"><section>
      <h1>Новий пароль</h1>
      <Notice error={ok ? error : error ?? "expired"} />
      {ok ? (
        <form action={resetPassword}>
          <input type="hidden" name="token" value={token} />
          <Password label="Придумай пароль" fresh />
          <Submit>Зберегти і увійти</Submit>
        </form>
      ) : <p><Link className="btn" href="/forgot">Замовити нове посилання</Link></p>}
    </section><Doorstep note="Майже все. Новий ключ, і ти вдома" /></main>
  );
}
