import Link from "next/link";
import { sellerIn } from "@air/db";
import { Missing } from "@/components/notices";
import { Founder, Reach, Requisites, support } from "@/components/offer";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("About us and contacts"), "/about");

export default async function About() {
  const t = await getT();
  const s = sellerIn(t.locale);
  return (
    <main className="plain wrap"><article>
      <h1>{t("About us")}</h1>
      <p className="lead">{t("AI Recruiter is software for people who look for a job done at a computer, wherever they live. It shows where the light is on and helps write a letter without made-up experience.")}</p>
      <Founder />
      <h2>{t("How we make money")}</h2><p>{t("Only on subscriptions from people who look for a job. Employers don’t pay us, and a place in the list can’t be bought.")}</p>
      <h2>{t("What we don’t do")}</h2>
      <ul><li>{t("We don’t place people in jobs and don’t take money for that.")}</li><li>{t("We don’t apply instead of you: you send every letter yourself.")}</li><li>{t("We don’t make up experience that isn’t in the CV.")}</li><li>{t("We don’t sell CVs or show them to employers.")}</li></ul>
      <h2>{t("The service is new")}</h2><p>{rich(t, "There are no customer reviews yet, and we won’t show made-up ones. Instead you can check any job without signing up and read <a>how we know</a>.", { a: (c) => <Link href={t.to("/how")}>{c}</Link> })}</p>
      {(s || support().any) && <><h2>{t("Contacts")}</h2>{support().any && <p><Reach /></p>}{s && <p><Requisites s={s} /></p>}</>}
    </article><aside className="keeper"><Missing start="/register" /></aside></main>
  );
}
