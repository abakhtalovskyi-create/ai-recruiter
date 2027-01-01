import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUp } from "@/components/gate";
import { Doorstep } from "@/components/landing";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("Sign up##title"), "/register");

export default async function Register({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const t = await getT();
  if (await currentUser()) redirect("/app");
  const { job } = await searchParams, [about] = job ? await sql`select id, title from jobs where id = ${String(job)}` : [];
  return (
    <main className="gate"><section>
      <h1>{about ? t("Let’s check whether you fit") : t("Create an account")}</h1>
      <p className="muted">{t("{title}No card needed.", { title: about ? t("Create an account, add your CV, and we’ll show how you match “{title}”. ", { title: about.title }) : t("The report, the jobs and 3 letters are free. ") })}</p>
      <SignUp job={about?.id as string | undefined} />
      <p>{rich(t, "Have an account already? <a>Log in</a>", { a: (c) => <Link href={t.to("/login")}>{c}</Link> })}</p>
      <p className="muted small">{rich(t, "By signing up you accept the <a>terms</a>. What we do with your data is written <a2>here</a2>.", { a: (c) => <Link href={t.to("/terms")}>{c}</Link>, a2: (c) => <Link href={t.to("/privacy")}>{c}</Link> })}</p>
    </section><Doorstep note={t("Come in. The tea is hot and the windows are counted")} /></main>
  );
}
