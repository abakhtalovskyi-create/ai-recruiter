import type { Metadata } from "next";
import { type UserRow, listUsers } from "@air/db";
import { type UserLine, UsersFrame } from "@/components/admin";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ago } from "@/lib/ui";
import type { W } from "@/lib/t";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("People") });
const DAY = 86_400_000;

function line(t: W, u: UserRow): UserLine {
  const age = (Date.now() - u.createdAt.getTime()) / DAY, paid = !!u.accessUntil && u.accessUntil > new Date();
  const note = u.applications ? t("Applications: {n}", { n: u.applications }) : u.confirmed ? t("Facts confirmed, no applications yet") : u.facts ? t("Facts not checked") : u.cvs ? t("The CV has not been read yet") : t("No CV");
  return { id: u.id, email: u.email, headline: u.headline, seen: ago(t, u.lastSeenAt), age, note, admin: u.isAdmin, blocked: u.blocked,
    view: [age <= 7 && "new", !u.isAdmin && !u.confirmed && age >= 1 && "stuck", u.applications > 0 && "active", paid && "paid", u.blocked && "blocked"].filter((x): x is string => !!x) };
}

export default async function UsersLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const t = await getT();
  const { rows, total } = await listUsers(sql, { size: 1000 });
  return <UsersFrame rows={rows.map((u) => line(t, u))} total={total}>{children}</UsersFrame>;
}
