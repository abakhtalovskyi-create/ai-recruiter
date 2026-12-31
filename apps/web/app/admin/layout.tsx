import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { overview, refundRequests } from "@air/db";
import { Icon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { logout } from "../actions";
import { findPeople } from "./actions";
import "../app.css";

export const metadata: Metadata = { title: { default: "Адмінка", template: "%s · Адмінка" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [o, refunds] = await Promise.all([overview(sql), refundRequests(sql, { open: true })]);
  return (
    <Shell home="/admin" label="Адмінка" tabs={4} rail={(await cookies()).get("air_rail")?.value === "1"} find={findPeople} hint="Пошта, посада або сторінка" nav={[
      { href: "/admin", text: "Сьогодні", icon: "today" }, { href: "/admin/users", text: "Люди", icon: "people" }, { href: "/admin/cv", text: "Резюме", icon: "cv", badge: o.cvFailed },
      { href: "/admin/jobs", text: "Вакансії", icon: "jobs" }, { href: "/admin/payments", text: "Оплати", icon: "money", group: 1, badge: refunds.length },
    ]} foot={<><Link href="/app"><Icon name="me" /><span>Мій кабінет</span></Link><form action={logout}><button><Icon name="exit" /><span>Вийти</span></button></form></>}>
      {children}
    </Shell>
  );
}
