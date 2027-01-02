import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { type NavItem, Shell } from "@/components/shell";
import { FREE_LETTERS } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { myAccess, offer, paidUntil } from "@/lib/pay";
import { day } from "@/lib/ui";
import { findNow, logout } from "../actions";
import "../app.css";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";
import { Spoken } from "@/components/spoken";

export const generateMetadata = async (): Promise<Metadata> => { const t = await getT(); return { title: { default: t("My account##cabinet"), template: t("%s · AI Recruiter") }, robots: { index: false } }; };

const NAV: NavItem[] = [
  { href: "/app", text: msg("Overview"), icon: "today" }, { href: "/app/path", text: msg("My way##nav"), icon: "path" }, { href: "/app/jobs", text: msg("Jobs"), icon: "jobs" }, { href: "/app/applications", text: msg("Applications"), icon: "apps" }, { href: "/app/people", text: msg("My people"), icon: "people" }, { href: "/app/report", text: msg("Report"), icon: "report" },
  { href: "/app/profile", text: msg("Profile"), icon: "me", group: 1 }, { href: "/app/settings", text: msg("Settings"), icon: "gear", group: 1 }, { href: "/app/billing", text: msg("Subscription"), icon: "money", group: 1 },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const user = await requireUser();
  const o = await offer(), [[due], a] = await Promise.all([sql<{ n: number }[]>`select count(*)::int as n from applications where user_id = ${user.id} and status in ('submitted','viewed') and remind_at <= now()`, myAccess(user.id)]);
  return (
    <Spoken><Shell nav={NAV.map((l) => ({ ...l, text: t(l.text), ...(l.href === "/app/applications" && { badge: due!.n }) }))} tabs={4} home="/app" label={t("My account##cabinet")} rail={(await cookies()).get("air_rail")?.value === "1"} find={findNow} hint={t("Job, company or page")}
      status={a.plan === "beta" ? null : <Link href="/app/billing" className="plan-now">
        {a.plan === "paid" ? <><b>{t("Subscription")}</b><span>{a.sub?.status === "active" && a.sub.nextChargeAt ? t("renews on {nextChargeAt}", { nextChargeAt: day(t, a.sub.nextChargeAt) }) : t("works until {a}", { a: paidUntil(t, a) })}</span></>
          : <><b>{a.freeLeft ? t("{freeLeft} free {freeLeft, plural, one{letter} other{letters}} left", { freeLeft: a.freeLeft }) : t("You already have free letters")}</b><span className="goal" aria-hidden="true">{Array.from({ length: FREE_LETTERS }, (_, i) => <i key={i} className={i < FREE_LETTERS - a.freeLeft ? "on" : ""} />)}</span><span>{o.open ? t("After that from {from} a month{freeLeft}", { from: o.perMonth, freeLeft: a.freeLeft ? t(", only if you want to") : "" }) : ""}</span></>}
      </Link>}
      chip={a.plan === "beta" ? null : <Link href="/app/billing" className="chip">{a.plan === "paid" ? t("Subscription") : a.freeLeft ? t("Letters: {freeLeft} left", { freeLeft: a.freeLeft }) : t("Subscribe")}</Link>}
      foot={<>
        {user.isAdmin && <Link href="/admin"><Icon name="people" /><span>{t("Admin")}</span></Link>}
        <form action={logout}><button><Icon name="exit" /><span>{t("Log out")}</span></button></form>
      </>}>
      {children}
    </Shell></Spoken>
  );
}
