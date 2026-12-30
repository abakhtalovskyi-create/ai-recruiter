import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { type NavItem, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { findNow, logout } from "../actions";
import "../app.css";

export const metadata: Metadata = { title: { default: "Кабінет", template: "%s · AI-рекрутер" }, robots: { index: false } };

const NAV: NavItem[] = [
  { href: "/app", text: "Огляд", icon: "today" }, { href: "/app/jobs", text: "Вакансії", icon: "jobs" }, { href: "/app/applications", text: "Заявки", icon: "apps" }, { href: "/app/report", text: "Звіт", icon: "report" },
  { href: "/app/profile", text: "Профіль", icon: "me", group: 1 }, { href: "/app/settings", text: "Налаштування", icon: "gear", group: 1, also: "/app/billing" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [due] = await sql<{ n: number }[]>`select count(*)::int as n from applications where user_id = ${user.id} and status in ('submitted','viewed') and remind_at <= now()`;
  return (
    <Shell nav={NAV.map((l) => (l.href === "/app/applications" ? { ...l, badge: due!.n } : l))} tabs={4} home="/app" label="Кабінет" rail={(await cookies()).get("air_rail")?.value === "1"} find={findNow} hint="Вакансія, компанія або сторінка"
      foot={<>
        {user.isAdmin && <Link href="/admin"><Icon name="people" /><span>Адмінка</span></Link>}
        <form action={logout}><button><Icon name="exit" /><span>Вийти</span></button></form>
      </>}>
      {children}
    </Shell>
  );
}
