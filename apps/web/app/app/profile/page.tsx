import { loadProfile } from "@air/db";
import { deleteMe, saveFacts, savePrefs } from "../../actions";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { redirect } from "next/navigation";

const KIND: Record<string, string> = { role: "Посада", skill: "Навичка", achievement: "Досягнення", education: "Освіта", certification: "Сертифікат", project: "Проєкт" };

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await requireUser();
  const { saved, error } = await searchParams;
  const p = await loadProfile(sql, user.id);
  if (!p || !p.facts.length) redirect("/app");
  const quotes = new Map((await sql`select id, source_quote from facts where user_id = ${user.id}`).map((r) => [r.id as string, r.source_quote as string | null]));
  const monthly = p.salaryFloor ? Math.round(p.salaryFloor.amount / 12) : "";

  return (
    <>
      <h1>Профіль</h1>
      {saved && <p className="notice ok">Збережено.</p>}
      {error === "confirm" && <p className="notice error">Щоб видалити дані, введи слово ВИДАЛИТИ.</p>}

      <form action={savePrefs} className="card">
        <h2 style={{ marginTop: 0 }}>Що шукаєш</h2>
        <label htmlFor="roles">Посади (через кому, до 5)</label>
        <input id="roles" name="roles" type="text" defaultValue={p.targetRoles.join(", ")} placeholder="Python Developer, Backend Engineer" />
        <div className="grid2">
          <div>
            <label htmlFor="seniority">Рівень</label>
            <select id="seniority" name="seniority" defaultValue={p.seniority ?? ""}>
              <option value="">не знаю</option>
              {["junior", "mid", "senior", "lead", "manager"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="english">Англійська</label>
            <select id="english" name="english" defaultValue={p.englishLevel ?? ""}>
              <option value="">не вказано</option>
              {["A1", "A2", "B1", "B2", "C1", "C2"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="city">Місто</label>
            <input id="city" name="city" type="text" defaultValue={p.locations.join(", ")} placeholder="Київ" />
          </div>
          <div>
            <label htmlFor="auth">Де можеш працювати офіційно (коди країн)</label>
            <input id="auth" name="auth" type="text" defaultValue={p.workAuthorization.join(", ")} placeholder="UA, PL" />
          </div>
          <div>
            <label htmlFor="salary">Мінімальна зарплата, $ на місяць</label>
            <input id="salary" name="salary" type="number" min="0" step="100" defaultValue={monthly} />
          </div>
        </div>
        <label>Формат роботи</label>
        {(["remote", "hybrid", "onsite"] as const).map((w) => (
          <label key={w} className="inline">
            <input type="checkbox" name="workplace" value={w} defaultChecked={p.workplaces.includes(w)} />
            {{ remote: "Віддалено", hybrid: "Гібрид", onsite: "Офіс" }[w]}
          </label>
        ))}
        <button className="btn" type="submit">Зберегти</button>
      </form>

      <form action={saveFacts} className="card">
        <h2 style={{ marginTop: 0 }}>Факти з резюме</h2>
        <p className="muted">Познач те, що правда. Тільки підтверджені факти потраплять у твої відгуки. Під кожним фактом цитата з резюме, звідки ми його взяли.</p>
        {p.facts.map((f) => (
          <div key={f.id} className="fact">
            <label className="inline">
              <input type="checkbox" name="fact" value={f.id} defaultChecked={f.confirmed} />
              <span><b>{KIND[f.kind] ?? f.kind}:</b> {f.text}{quotes.get(f.id) && <small>«{quotes.get(f.id)}»</small>}</span>
            </label>
          </div>
        ))}
        <button className="btn" type="submit">Підтвердити і перейти до звіту</button>
      </form>

      <form action={deleteMe} className="card">
        <h2 style={{ marginTop: 0 }}>Мої дані</h2>
        <p><a href="/api/me/export">Завантажити все, що ми про тебе зберігаємо (JSON)</a></p>
        <h3>Видалити мої дані</h3>
        <p className="muted">Видалимо резюме, профіль, факти і всю історію. Відновити не вийде.</p>
        <input name="confirm" type="text" placeholder="Введи ВИДАЛИТИ" />
        <p><button className="btn danger" type="submit">Видалити все</button></p>
      </form>
    </>
  );
}
