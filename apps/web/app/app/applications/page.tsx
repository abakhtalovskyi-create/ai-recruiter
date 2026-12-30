import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_STATUSES, listApplications, type AppRow } from "@air/db";
import { Submit } from "@/components/client";
import { Notice } from "@/components/notice";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { APP_STATUS, day } from "@/lib/ui";
import { updateApplication } from "../../actions";

export const metadata: Metadata = { title: "Заявки" };
const DONE = { applied: "Заявку додано. Коли відповідять, зміни тут стан.", saved: "Збережено." };
const TONE: Record<string, string> = { offer: "ok", interview: "accent", final: "accent", screen: "accent", rejected: "bad", ghosted: "warn" };

function Row({ a }: { a: AppRow }) {
  const prep = ["viewed", "screen", "interview", "final"].includes(a.status);
  return (
    <article className="card">
      <div className="between">
        <div>
          <h2 style={{ marginBottom: 2 }}><Link href={`/app/jobs/${encodeURIComponent(a.jobId)}`}>{a.title}</Link></h2>
          <p className="muted">{a.company} · подано {day(a.submittedAt)}{a.remindAt && ` · нагадаємо ${day(a.remindAt)}`}</p>
        </div>
        <span className={`tag ${TONE[a.status] ?? ""}`}>{APP_STATUS[a.status]}</span>
      </div>
      {prep && <p><Link href={`/app/jobs/${encodeURIComponent(a.jobId)}#interview`}>Підготуватися до інтервʼю</Link></p>}
      <details>
        <summary>Змінити стан або нотатки</summary>
        <form action={updateApplication}>
          <input type="hidden" name="app" value={a.id} /><input type="hidden" name="was" value={a.status} />
          <label htmlFor={`s-${a.id}`}>Стан</label>
          <select id={`s-${a.id}`} name="status" defaultValue={a.status}>{Object.entries(APP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label htmlFor={`n-${a.id}`}>Нотатки</label>
          <textarea id={`n-${a.id}`} name="notes" rows={3} maxLength={4000} defaultValue={a.notes ?? ""} placeholder="Імʼя рекрутера, дата дзвінка, про що домовилися" />
          <Submit>Зберегти</Submit>
        </form>
      </details>
      {a.notes && <p className="muted small" style={{ whiteSpace: "pre-wrap", marginTop: 10 }}>{a.notes}</p>}
    </article>
  );
}

export default async function Applications({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const user = await requireUser();
  const { done } = await searchParams;
  const apps = await listApplications(sql, user.id);
  const open = apps.filter((a) => OPEN_STATUSES.includes(a.status)), closed = apps.filter((a) => !OPEN_STATUSES.includes(a.status));
  return (
    <>
      <h1>Мої заявки</h1>
      <Notice ok={!!done && DONE[done as keyof typeof DONE]} />
      {!apps.length && <div className="card"><p>Тут будуть надіслані заявки. Відкрий вакансію, скопіюй готовий текст і після надсилання натисни «Заявку надіслано».</p><Link className="btn" href="/app/jobs">До вакансій</Link></div>}
      {open.length > 0 && <h2>В процесі: {open.length}</h2>}
      {open.map((a) => <Row key={a.id} a={a} />)}
      {closed.length > 0 && <h2>Завершені: {closed.length}</h2>}
      {closed.map((a) => <Row key={a.id} a={a} />)}
    </>
  );
}
