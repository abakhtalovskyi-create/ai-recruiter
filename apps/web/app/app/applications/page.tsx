import type { Metadata } from "next";
import Link from "next/link";
import { followUp, plural } from "@air/core";
import { listApplications } from "@air/db";
import { Board } from "@/components/board";
import { FollowUp } from "@/components/follow-up";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { day } from "@/lib/ui";

export const metadata: Metadata = { title: "Заявки" };

export default async function Applications() {
  const user = await requireUser(), apps = await listApplications(sql, user.id), now = Date.now();
  const cards = apps.map((a) => ({ id: a.id, jobId: a.jobId, title: a.title, company: a.company, url: a.url, status: a.status, notes: a.notes ?? "", sent: day(a.submittedAt),
    days: Math.max(0, Math.floor((now - (a.submittedAt ?? a.statusChangedAt).getTime()) / 86_400_000)), due: ["submitted", "viewed"].includes(a.status) && !!a.remindAt && a.remindAt.getTime() <= now }));
  const due = cards.filter((c) => c.due), answered = apps.filter((a) => !["submitted", "ghosted", "withdrawn"].includes(a.status)).length;
  const ask = (c: (typeof cards)[number]) => <FollowUp key={c.id} id={c.id} url={c.url} title={c.company} note={`${c.title}, ${c.days} ${plural(c.days, "день", "дні", "днів")} без новин`} text={followUp({ title: c.title, days: c.days })} />;
  if (!apps.length) return (
    <div className="page"><div className="head"><h1>Заявки</h1></div><div className="blank"><h2>Тут буде видно, хто відповів, а хто мовчить</h2><p style={{ maxWidth: "52ch" }}>Відкрий вакансію, скопіюй готовий текст і після надсилання натисни «Заявку надіслано». Далі рахуємо дні ми.</p><Link className="btn" href="/app/jobs">До вакансій</Link></div></div>
  );
  return (
    <div>
      <div className="head"><div><h1>Заявки</h1><p className="muted">{answered ? `Відповіли ${answered} з ${apps.length}.` : `${apps.length} ${plural(apps.length, "заявка", "заявки", "заявок")}, відповідей ще немає.`} <span className="only-mouse">Перетягуй картки, коли щось змінюється. </span>Через 21 день тиші заявка закривається сама.</p></div></div>
      {due.length > 0 && <section style={{ maxWidth: 1120, marginBottom: 32 }}><h2 className="part-h">Час нагадати про себе</h2>{due.slice(0, 2).map(ask)}{due.length > 2 && <details style={{ marginTop: 14 }}><summary>Ще {due.length - 2}</summary>{due.slice(2).map(ask)}</details>}</section>}
      <Board cards={cards} />
    </div>
  );
}
