import Link from "next/link";
import { listApplications } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { changeStatus } from "../../actions";

export const dynamic = "force-dynamic";

const STATUS_UA: Record<string, string> = {
  submitted: "Подано", viewed: "Переглянули", screen: "Скринінг", interview: "Інтервʼю", final: "Фінал",
  offer: "Офер", rejected: "Відмова", ghosted: "Без відповіді", withdrawn: "Відкликав",
};

export default async function Applications() {
  const user = await requireUser();
  const apps = await listApplications(sql, user.id);
  return (
    <>
      <h1>Мої заявки</h1>
      {!apps.length && <p className="muted">Поки порожньо. Відкрий вакансію з добірки і натисни «Я подався».</p>}
      {apps.map((a) => (
        <div key={a.id} className="card">
          <b><Link href={`/app/jobs/${encodeURIComponent(a.jobId)}`}>{a.title}</Link></b> · {a.company}
          <p className="muted">Подано {a.submittedAt ? new Date(a.submittedAt).toLocaleDateString("uk-UA") : "—"}
            {a.remindAt ? `, нагадаємо ${new Date(a.remindAt).toLocaleDateString("uk-UA")}` : ""}</p>
          <form action={changeStatus} style={{ display: "flex", gap: 8 }}>
            <input type="hidden" name="app" value={a.id} />
            <select name="status" defaultValue={a.status}>
              {Object.entries(STATUS_UA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className="btn ghost" type="submit">Оновити</button>
          </form>
        </div>
      ))}
    </>
  );
}
