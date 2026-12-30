import type { Metadata } from "next";
import { overview } from "@air/db";
import { NavLinks } from "@/components/client";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";

export const metadata: Metadata = { title: "Адмінка", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const o = await overview(sql);
  return (
    <>
      <NavLinks label="Адмінка" links={[
        { href: "/admin", text: "Стан" }, { href: "/admin/users", text: "Користувачі" }, { href: "/admin/cv", text: "Резюме", badge: o.cvFailed },
        { href: "/admin/jobs", text: "Вакансії" }, { href: "/admin/payments", text: "Оплати" },
      ]} />
      {children}
    </>
  );
}
