import type { Metadata } from "next";
import { type UserRow, listUsers } from "@air/db";
import { type UserLine, UsersFrame } from "@/components/admin";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ago } from "@/lib/ui";

export const metadata: Metadata = { title: "Люди" };
const DAY = 86_400_000;

function line(u: UserRow): UserLine {
  const age = (Date.now() - u.createdAt.getTime()) / DAY, paid = !!u.accessUntil && u.accessUntil > new Date();
  const note = u.applications ? `Заявок: ${u.applications}` : u.confirmed ? "Факти підтверджено, заявок ще немає" : u.facts ? "Не перевірено факти" : u.cvs ? "Резюме ще не прочитано" : "Немає резюме";
  return { id: u.id, email: u.email, headline: u.headline, seen: ago(u.lastSeenAt), age, note, admin: u.isAdmin, blocked: u.blocked,
    view: [age <= 7 && "new", !u.isAdmin && !u.confirmed && age >= 1 && "stuck", u.applications > 0 && "active", paid && "paid", u.blocked && "blocked"].filter((x): x is string => !!x) };
}

export default async function UsersLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const { rows, total } = await listUsers(sql, { size: 1000 });
  return <UsersFrame rows={rows.map(line)} total={total}>{children}</UsersFrame>;
}
