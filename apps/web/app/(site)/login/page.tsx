import Link from "next/link";
import { redirect } from "next/navigation";
import { SignIn } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { currentUser } from "@/lib/auth";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("Log in##title"), "/login");

export default async function Login() {
  const t = await getT();
  if (await currentUser()) redirect("/app");
  return (
    <main className="gate"><section>
      <h1>{t("Log in##title")}</h1>
      <SignIn />
      <p>{rich(t, "No account yet? <a>Sign up</a>", { a: (c) => <Link href={t.to("/register")}>{c}</Link> })}</p>
    </section><Doorstep note={t("Oh, it’s you again. While you were away, the light in some windows has changed")} /></main>
  );
}
