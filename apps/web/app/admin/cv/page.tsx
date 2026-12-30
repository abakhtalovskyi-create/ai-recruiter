import Link from "next/link";
import { listCvs, statusKeys } from "@air/db";
import { Submit } from "@/components/client";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CV_STATUS, dayTime } from "@/lib/ui";
import { retry } from "../actions";

const DONE = { retry: "Резюме знову в черзі.", applied: "Профіль створено. Користувач побачить факти для перевірки." };

export default async function Cvs({ searchParams }: { searchParams: Promise<{ all?: string; done?: string }> }) {
  await requireAdmin();
  const { all, done } = await searchParams;
  const [cvs, keys] = await Promise.all([listCvs(sql, { all: all === "1" }), statusKeys(sql)]);
  return (
    <>
      <div className="between"><h1>Резюме</h1><Link href={all ? "/admin/cv" : "/admin/cv?all=1"}>{all ? "Лише ті, що чекають" : "Показати всі"}</Link></div>
      {done && done in DONE && <p className="notice ok" role="status">{DONE[done as keyof typeof DONE]}</p>}
      {(keys.get("worker")?.value.llm ?? "none") === "none" && <p className="notice warn">Доступ до моделі не налаштовано, тому резюме самі не розбираються. Їх можна розібрати вручну.</p>}
      <div className="card scroll">
        {cvs.length ? (
          <table>
            <thead><tr><th>Файл</th><th>Користувач</th><th>Коли</th><th>Стан</th><th /></tr></thead>
            <tbody>{cvs.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/admin/cv/${c.id}`}>{c.fileName}</Link><br /><span className="muted small">{c.chars} символів</span></td>
                <td><Link href={`/admin/users/${c.userId}`}>{c.email}</Link></td><td>{dayTime(c.createdAt)}</td>
                <td><span className={`tag ${c.status === "failed" ? "bad" : c.status === "extracted" ? "ok" : ""}`}>{CV_STATUS[c.status]}</span>{c.error && <p className="muted small">{c.error}, спроб: {c.attempts}</p>}</td>
                <td>{c.status === "failed" && <form action={retry}><input type="hidden" name="cv" value={c.id} /><Submit className="btn ghost sm">Ще раз</Submit></form>}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="muted">Черга порожня, усе розібрано.</p>}
      </div>
    </>
  );
}
