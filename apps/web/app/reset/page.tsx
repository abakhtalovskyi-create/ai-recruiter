import type { Metadata } from "next";
import Link from "next/link";
import { resetValid } from "@air/db";
import { Submit } from "@/components/client";
import { Notice } from "@/components/notice";
import { sql } from "@/lib/db";
import { resetPassword } from "../actions";

export const metadata: Metadata = { title: "Новий пароль", robots: { index: false }, referrer: "no-referrer" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  const ok = !!token && (await resetValid(sql, token));
  return (
    <div className="narrow">
      <h1>Новий пароль</h1>
      <Notice error={ok ? error : error ?? "expired"} />
      {ok ? (
        <form action={resetPassword} className="card">
          <input type="hidden" name="token" value={token} />
          <label htmlFor="password" style={{ marginTop: 0 }}>Придумай пароль</label>
          <input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" aria-describedby="pw" />
          <p id="pw" className="hint">Щонайменше 8 символів. На інших пристроях доведеться увійти знову.</p>
          <Submit>Зберегти і увійти</Submit>
        </form>
      ) : <p><Link href="/login">До входу</Link></p>}
    </div>
  );
}
