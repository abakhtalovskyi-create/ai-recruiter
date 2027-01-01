import type { Metadata } from "next";
import Link from "next/link";
import { mailOn } from "@air/db";
import { Forgot } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { Reach, support } from "@/components/offer";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Forgotten password"), robots: { index: false } });

export default async function ForgotPage() {
  const t = await getT();
  return (
    <main className="gate"><section>
      <h1>{t("Forgot your password?")}</h1>
      {mailOn() ? <><p className="muted">{t("We’ll send a link to set a new one.")}</p><Forgot /></>
        : <p>{support().any ? <>{rich(t, "Write to {reach} from the email your account is on, and we’ll send a link for a new password.", { reach: <Reach /> })}</> : t("Getting a password back by email is not set up yet.")}</p>}
      <p><Link href={t.to("/login")}>{t("Back to log in")}</Link></p>
    </section><Doorstep note={t("Lost the key? It happens. We’ll make a new one")} /></main>
  );
}
