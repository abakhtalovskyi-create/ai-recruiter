import type { Metadata } from "next";
import { NavLinks } from "@/components/client";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Кабінет", robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <NavLinks label="Кабінет" links={[
        { href: "/app", text: "Огляд" }, { href: "/app/jobs", text: "Вакансії" }, { href: "/app/applications", text: "Заявки" },
        { href: "/app/report", text: "Звіт" }, { href: "/app/profile", text: "Профіль" }, { href: "/app/settings", text: "Налаштування" },
      ]} />
      {children}
    </>
  );
}
