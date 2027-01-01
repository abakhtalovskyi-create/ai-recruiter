import Link from "next/link";
import { cookies, headers } from "next/headers";
import { pickLocale } from "@air/core";
import { Contact } from "@/components/offer";
import { Logo } from "@/components/reply";
import { currentUser } from "@/lib/auth";
import "../site.css";
import { rich } from "@/lib/rich";
import { LANG, getT } from "@/lib/i18n";
import { LanguageOffer, Languages } from "@/components/ways";
import { Spoken } from "@/components/spoken";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const [user, jar, h] = await Promise.all([currentUser(), cookies(), headers()]), prefers = jar.has(LANG) ? null : pickLocale(h.get("accept-language"));
  return (
    <Spoken><div className="site">
      {prefers && prefers !== t.locale && <LanguageOffer prefers={prefers} />}
      <header className="top">
        <div className="wrap">
          <Link href={t.to("/")} className="brand">{rich(t, "{logo}AI Recruiter", { logo: <Logo /> })}</Link>
          <nav aria-label={t("Main menu")}>
            <Link className="wide" href={t.to("/how")}>{t("How we know it")}</Link><Link className="wide" href={t.to("/#price")}>{t("Price")}</Link>
            <Languages others />
            {user ? <Link className="btn sm" href="/app">{t("My account")}</Link> : <><Link href={t.to("/login")}>{t("Log in")}</Link><Link className="btn sm wide" href={t.to("/register")}>{t("Start")}</Link></>}
          </nav>
        </div>
      </header>
      {children}
      <footer className="foot"><div className="wrap"><Contact /><Languages /></div></footer>
    </div></Spoken>
  );
}
