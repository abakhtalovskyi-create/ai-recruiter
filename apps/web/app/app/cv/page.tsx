import type { Metadata } from "next";
import { listCvs } from "@air/db";
import { Refresh, Submit } from "@/components/client";
import { Notice } from "@/components/notice";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CV_STATUS, dayTime } from "@/lib/ui";
import { uploadCv } from "../../actions";

export const metadata: Metadata = { title: "Резюме" };

export default async function Cv({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const { error } = await searchParams;
  const cvs = await listCvs(sql, { userId: user.id });
  return (
    <>
      <h1>Резюме</h1>
      <Notice error={error} />
      <form action={uploadCv} className="card">
        <label htmlFor="cv" style={{ marginTop: 0 }}>Файл резюме</label>
        <input id="cv" type="file" name="cv" required aria-describedby="cv-hint" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" />
        <p id="cv-hint" className="hint">PDF, DOCX або TXT, до 8 МБ. Скани без тексту не підійдуть.{cvs.length > 0 && " Нове резюме замінить факти в профілі. Підтверджене раніше, що не змінилося, залишиться підтвердженим."}</p>
        <label className="inline">
          <input type="checkbox" name="consent" required />
          <span>Погоджуюся, що моє резюме обробляють для підбору вакансій, звіту і текстів відгуків. Я можу видалити всі дані будь-коли. <a href="/privacy" target="_blank">Деталі</a></span>
        </label>
        <Submit busy="Завантажуємо…">Завантажити</Submit>
      </form>
      {cvs.some((c) => c.status === "parsed" || c.status === "processing") && <Refresh />}
      {cvs.length > 0 && (
        <section className="card scroll">
          <h2>Завантажені</h2>
          <table>
            <thead><tr><th>Файл</th><th>Коли</th><th>Стан</th></tr></thead>
            <tbody>{cvs.map((c) => <tr key={c.id}><td>{c.fileName}</td><td>{dayTime(c.createdAt)}</td><td>{CV_STATUS[c.status]}</td></tr>)}</tbody>
          </table>
        </section>
      )}
    </>
  );
}
