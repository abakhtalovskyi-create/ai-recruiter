import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { type NavItem, Shell } from "@/components/shell";
import { plural } from "@air/core";
import { FREE_LETTERS } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { myAccess, offer, paidUntil } from "@/lib/pay";
import { day } from "@/lib/ui";
import { findNow, logout } from "../actions";
import "../app.css";

export const metadata: Metadata = { title: { default: "Кабінет", template: "%s · AI-рекрутер" }, robots: { index: false } };

const NAV: NavItem[] = [
  { href: "/app", text: "Огляд", icon: "today" }, { href: "/app/jobs", text: "Вакансії", icon: "jobs" }, { href: "/app/applications", text: "Заявки", icon: "apps" }, { href: "/app/report", text: "Звіт", icon: "report" },
  { href: "/app/profile", text: "Профіль", icon: "me", group: 1 }, { href: "/app/settings", text: "Налаштування", icon: "gear", group: 1 }, { href: "/app/billing", text: "Підписка", icon: "money", group: 1 },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const o = offer(), [[due], a] = await Promise.all([sql<{ n: number }[]>`select count(*)::int as n from applications where user_id = ${user.id} and status in ('submitted','viewed') and remind_at <= now()`, myAccess(user.id)]);
  return (
    <Shell nav={NAV.map((l) => (l.href === "/app/applications" ? { ...l, badge: due!.n } : l))} tabs={4} home="/app" label="Кабінет" rail={(await cookies()).get("air_rail")?.value === "1"} find={findNow} hint="Вакансія, компанія або сторінка"
      status={a.plan === "beta" ? null : <Link href="/app/billing" className="plan-now">
        {a.plan === "paid" ? <><b>Підписка</b><span>{a.sub?.status === "active" && a.sub.nextChargeAt ? `продовжиться ${day(a.sub.nextChargeAt)}` : `діє до ${paidUntil(a)}`}</span></>
          : <><b>{a.freeLeft ? `Ще ${a.freeLeft} ${plural(a.freeLeft, "безкоштовний відгук", "безкоштовні відгуки", "безкоштовних відгуків")}` : "Безкоштовні відгуки вже є"}</b><span className="goal" aria-hidden="true">{Array.from({ length: FREE_LETTERS }, (_, i) => <i key={i} className={i < FREE_LETTERS - a.freeLeft ? "on" : ""} />)}</span><span>{o.open ? `Далі від 300 ₴ на місяць${a.freeLeft ? ", лише якщо захочеш" : ""}` : ""}</span></>}
      </Link>}
      chip={a.plan === "beta" ? null : <Link href="/app/billing" className="chip">{a.plan === "paid" ? "Підписка" : a.freeLeft ? `Відгуків: ще ${a.freeLeft}` : "Підписатися"}</Link>}
      foot={<>
        {user.isAdmin && <Link href="/admin"><Icon name="people" /><span>Адмінка</span></Link>}
        <form action={logout}><button><Icon name="exit" /><span>Вийти</span></button></form>
      </>}>
      {children}
    </Shell>
  );
}
