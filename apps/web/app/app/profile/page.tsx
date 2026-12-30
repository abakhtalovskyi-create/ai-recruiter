import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { CheckAll, Submit } from "@/components/client";
import { Notice } from "@/components/notice";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { SENIORITY } from "@/lib/ui";
import { saveFacts, savePrefs } from "../../actions";

export const metadata: Metadata = { title: "Профіль" };

const KIND: Record<string, string> = { role: "Досвід", achievement: "Досягнення", project: "Проєкт", skill: "Навичка", education: "Освіта", certification: "Сертифікат" };
const COUNTRIES = { UA: "Україна", PL: "Польща", DE: "Німеччина", ES: "Іспанія", CZ: "Чехія", GB: "Велика Британія", US: "США" } as const;

export default async function Profile({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const user = await requireUser();
  const { done, error } = await searchParams;
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.length) redirect("/app");
  const quotes = new Map((await sql<{ id: string; source_quote: string | null }[]>`select id, source_quote from facts where user_id = ${user.id}`).map((r) => [r.id, r.source_quote]));
  const first = !p.facts.some((f) => f.confirmed);
  const other = p.workAuthorization.filter((c) => !(c in COUNTRIES));

  const facts = (
    <form action={saveFacts} className="card" id="facts">
      <div className="between"><h2>Факти з резюме</h2><CheckAll name="fact">Позначити або зняти всі</CheckAll></div>
      <p className="muted">Познач те, що правда. Лише підтверджене потрапляє у відгуки. Під фактом цитата, з якої ми його взяли.</p>
      {p.facts.map((f) => (
        <div key={f.id} className="fact">
          <label className="inline">
            <input type="checkbox" name="fact" value={f.id} defaultChecked={f.confirmed} />
            <span><b>{KIND[f.kind] ?? "Факт"}:</b> {f.text}{quotes.get(f.id) && quotes.get(f.id) !== f.text && <small>«{quotes.get(f.id)}»</small>}</span>
          </label>
        </div>
      ))}
      <Submit>{first ? "Підтвердити і відкрити звіт" : "Зберегти факти"}</Submit>
      <p className="hint">Щось неточно? Виправ у резюме і <Link href="/app/cv">завантаж його ще раз</Link>.</p>
    </form>
  );
  const prefs = (
    <form action={savePrefs} className="card">
      <h2>Що шукаєш</h2>
      <label htmlFor="roles">Посади через кому, до пʼяти</label>
      <input id="roles" name="roles" type="text" required defaultValue={p.targetRoles.join(", ")} placeholder="Python Developer, Backend Engineer" aria-describedby="roles-hint" />
      <p id="roles-hint" className="hint">Пиши так, як посади називають у вакансіях, зазвичай англійською.</p>
      <div className="grid2">
        <div>
          <label htmlFor="seniority">Рівень</label>
          <select id="seniority" name="seniority" defaultValue={p.seniority ?? ""}>
            <option value="">Не знаю</option>
            {["intern", "junior", "mid", "senior", "lead", "manager"].map((s) => <option key={s} value={s}>{SENIORITY[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="english">Англійська</label>
          <select id="english" name="english" defaultValue={p.englishLevel ?? ""}>
            <option value="">Не вказано</option>
            {["A1", "A2", "B1", "B2", "C1", "C2"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="city">Місто</label>
          <input id="city" name="city" type="text" defaultValue={p.locations.join(", ")} placeholder="Київ" />
        </div>
        <div>
          <label htmlFor="salary">Мінімальна зарплата, $ на місяць</label>
          <input id="salary" name="salary" type="number" inputMode="numeric" min="0" step="50" defaultValue={p.salaryFloor ? Math.round(p.salaryFloor.amount / 12) : ""} />
        </div>
      </div>
      <fieldset>
        <legend>Формат роботи</legend>
        <div className="row">{(["remote", "hybrid", "onsite"] as const).map((w) => (
          <label key={w} className="inline"><input type="checkbox" name="workplace" value={w} defaultChecked={p.workplaces.includes(w)} />{{ remote: "Віддалено", hybrid: "Гібрид", onsite: "Офіс" }[w]}</label>
        ))}</div>
      </fieldset>
      <fieldset>
        <legend>Де можеш працювати офіційно</legend>
        <div className="row">{Object.entries(COUNTRIES).map(([c, t]) => (
          <label key={c} className="inline"><input type="checkbox" name="auth" value={c} defaultChecked={p.workAuthorization.includes(c)} />{t}</label>
        ))}</div>
        <label htmlFor="auth_other">Інші країни, дволітерні коди</label>
        <input id="auth_other" name="auth_other" type="text" defaultValue={other.join(", ")} placeholder="NL, PT" />
      </fieldset>
      <Submit>Зберегти умови</Submit>
    </form>
  );
  return (
    <>
      <div className="between"><h1>Профіль</h1><Link href="/app/cv">Завантажити нове резюме</Link></div>
      <Notice error={error} ok={done === "prefs" && "Умови збережено, список вакансій уже оновлено."} />
      {first ? <>{facts}{prefs}</> : <>{prefs}{facts}</>}
    </>
  );
}
