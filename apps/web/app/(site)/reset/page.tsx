import type { Metadata } from "next";
import Link from "next/link";
import { resetValid } from "@air/db";
import { Submit } from "@/components/client";
import { Backdrop } from "@/components/landing";
import { Notice } from "@/components/notice";
import { sql } from "@/lib/db";
import { market } from "@/lib/market";
import { resetPassword } from "../../actions";

export const metadata: Metadata = { title: "Новий пароль", robots: { index: false }, referrer: "no-referrer" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  const ok = !!token && (await resetValid(sql, token));
  const spots = (await market(500)).map(({ id, l }) => ({ id, l }));
  return (
    <main className="gate"><section>
      <h1>Новий пароль</h1>
      <Notice error={ok ? error : error ?? "expired"} />
      {ok ? (
        <form action={resetPassword}>
          <input type="hidden" name="token" value={token} />
          <label htmlFor="password">Придумай пароль</label>
          <input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" aria-describedby="pw" />
          <p id="pw" className="hint">Щонайменше 8 символів. На інших пристроях доведеться увійти знову.</p>
          <Submit>Зберегти і увійти</Submit>
        </form>
      ) : <p><Link href="/login">До входу</Link></p>}
    </section><aside><Backdrop spots={spots} /><p>Майже все. Новий пароль, і ти в кабінеті</p></aside></main>
  );
}
