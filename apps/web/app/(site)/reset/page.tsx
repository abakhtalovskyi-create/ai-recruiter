import type { Metadata } from "next";
import Link from "next/link";
import { resetValid } from "@air/db";
import { Submit } from "@/components/client";
import { Password } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { Notice } from "@/components/notice";
import { sql } from "@/lib/db";
import { resetPassword } from "../../actions";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("New password"), robots: { index: false }, referrer: "no-referrer" });

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const t = await getT();
  const { token, error } = await searchParams;
  const ok = !!token && (await resetValid(sql, token));
  return (
    <main className="gate"><section>
      <h1>{t("New password")}</h1>
      <Notice error={ok ? error : error ?? "expired"} />
      {ok ? (
        <form action={resetPassword}>
          <input type="hidden" name="token" value={token} />
          <Password label={t("Choose a password")} fresh />
          <Submit>{t("Save and log in")}</Submit>
        </form>
      ) : <p><Link className="btn" href={t.to("/forgot")}>{t("Ask for a new link")}</Link></p>}
    </section><Doorstep note={t("Nearly there. A new key, and you’re home")} /></main>
  );
}
