import Link from "next/link";
import { notFound } from "next/navigation";
import { logAdmin } from "@air/db";
import { Submit } from "@/components/client";
import { Notice } from "@/components/notice";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CV_STATUS, dayTime } from "@/lib/ui";
import { applyByHand } from "../../actions";

export default async function CvPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [c] = await sql<{ user_id: string; email: string; file_name: string; text: string | null; status: string; extraction: unknown; created_at: Date }[]>`
    select c.user_id, u.email, c.file_name, c.text, c.status, c.extraction, c.created_at from cv_uploads c join auth.users u on u.id = c.user_id where c.id = ${id}`;
  if (!c) notFound();
  await logAdmin(sql, admin.id, "cv_open", id); // the privacy page promises every opening is recorded
  return (
    <>
      <p><Link href="/admin/cv">Усі резюме</Link></p>
      <h1>{c.file_name}</h1>
      <p className="muted"><Link href={`/admin/users/${c.user_id}`}>{c.email}</Link>, {dayTime(c.created_at)}, {CV_STATUS[c.status]}. Перегляд записано в журнал.</p>
      <Notice error={error} />
      <section className="card"><h2>Текст</h2><pre className="cv">{c.text ?? "Тексту немає."}</pre></section>
      <form action={applyByHand} className="card">
        <h2>Розбір</h2>
        <p className="muted">JSON у форматі розбору. Збереження створить або замінить профіль користувача, факти користувач підтвердить у кабінеті.</p>
        <input type="hidden" name="cv" value={id} />
        <label htmlFor="json">JSON</label>
        <textarea id="json" name="json" rows={14} required spellCheck={false} style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontSize: 14 }} defaultValue={c.extraction ? JSON.stringify(c.extraction, null, 2) : ""} />
        <Submit>Зберегти розбір</Submit>
      </form>
    </>
  );
}
