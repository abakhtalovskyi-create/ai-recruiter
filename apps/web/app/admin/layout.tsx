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
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";
import { Spoken } from "@/components/spoken";
import { LangButton } from "@/components/ways";

export const generateMetadata = async (): Promise<Metadata> => { const t = await getT(); return { title: { default: t("Admin"), template: t("%s · Admin") }, robots: { index: false } }; };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  await requireAdmin();
  const [o, refunds] = await Promise.all([overview(sql), refundRequests(sql, { open: true })]);
  return (
    <Spoken><Shell home="/admin" label={t("Admin")} tabs={4} rail={(await cookies()).get("air_rail")?.value === "1"} find={findPeople} hint={t("Email, job title or page")} nav={[
      { href: "/admin", text: t("Today"), icon: "today" }, { href: "/admin/users", text: t("People"), icon: "people" }, { href: "/admin/cv", text: t("CVs"), icon: "cv", badge: o.cvFailed },
      { href: "/admin/jobs", text: t("Jobs"), icon: "jobs" }, { href: "/admin/payments", text: t("Payments"), icon: "money", group: 1, badge: refunds.length },
    ]} foot={<><LangButton /><Link href="/app"><Icon name="me" /><span>{t("My account")}</span></Link><form action={logout}><button><Icon name="exit" /><span>{t("Log out")}</span></button></form></>}>
      {children}
    </Shell></Spoken>
  );
}
