"use client";
import { useEffect, useRef, useState } from "react";
import { plural } from "@air/core/src/text";
import { countPrefs, savePrefs } from "@/app/actions";
import { useToast } from "./toast";

export interface PrefValues { roles: string[]; seniority: string; english: string; city: string; salary: number | null; workplaces: string[]; auth: string[] }
const COUNTRIES = { UA: "Україна", PL: "Польща", DE: "Німеччина", ES: "Іспанія", CZ: "Чехія", GB: "Велика Британія", US: "США" } as const;
const LEVEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead", manager: "Менеджер" } as const;

/** What to look for, with the number of vacancies changing while the person changes the conditions. */
export function Prefs({ v, auto }: { v: PrefValues; /** While the CV is being read, answers save themselves: the page moves on by itself. */ auto?: boolean }) {
  const form = useRef<HTMLFormElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), toast = useToast(), touched = useRef(false);
  const [n, setN] = useState<number | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const count = () => { clearTimeout(timer.current); timer.current = setTimeout(async () => { if (!form.current) return;
    const fd = new FormData(form.current); setN(await countPrefs(fd).catch(() => null)); if (auto && touched.current) await savePrefs(fd).catch(() => null); }, 300); };
  useEffect(() => { count(); return () => clearTimeout(timer.current); }, []);
  const other = v.auth.filter((c) => !(c in COUNTRIES));
  const pills = (name: string, all: Record<string, string>, on: string[], type: "checkbox" | "radio" = "checkbox") => (
    <div className="pills">{Object.entries(all).map(([k, t]) => <label key={k}><input type={type} name={name} value={k} defaultChecked={on.includes(k)} /><span>{t}</span></label>)}</div>
  );
  return (
    <form ref={form} onChange={() => { touched.current = true; count(); }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      const r = await savePrefs(new FormData(e.currentTarget)).catch(() => ({ error: "Не вдалося зберегти. Перевір інтернет." }));
      setBusy(false);
      if (r.error) setError(r.error); else toast("Умови збережено, вакансії вже перераховано");
    }}>
      <label htmlFor="roles" style={{ marginTop: 0 }}>Посади, до п’яти через кому</label>
      <input id="roles" name="roles" type="text" required defaultValue={v.roles.join(", ")} placeholder="Python Developer, Backend Engineer" aria-describedby="roles-hint" />
      <p id="roles-hint" className="hint">Так, як їх пишуть у вакансіях, зазвичай англійською.</p>
      <fieldset><legend>Рівень</legend>{pills("seniority", { ...LEVEL, "": "Не знаю" }, [v.seniority], "radio")}</fieldset>
      <fieldset><legend>Формат</legend>{pills("workplace", { remote: "Віддалено", hybrid: "Гібрид", onsite: "Офіс" }, v.workplaces)}</fieldset>
      <fieldset><legend>Англійська</legend>{pills("english", { A1: "A1", A2: "A2", B1: "B1", B2: "B2", C1: "C1", C2: "C2", "": "Не знаю" }, [v.english], "radio")}</fieldset>
      <div className="grid2">
        <div><label htmlFor="salary">Мінімум, $ на місяць</label><input id="salary" name="salary" type="number" inputMode="numeric" min="0" step="50" defaultValue={v.salary ?? ""} placeholder="Не важливо" /></div>
        <div><label htmlFor="city">Місто</label><input id="city" name="city" type="text" defaultValue={v.city} placeholder="Київ" /></div>
      </div>
      <fieldset><legend>Де можеш працювати офіційно</legend>{pills("auth", COUNTRIES, v.auth)}
        <details style={{ marginTop: 10 }} open={other.length > 0}><summary className="small">Інша країна</summary><label htmlFor="auth_other">Дволітерні коди через кому</label><input id="auth_other" name="auth_other" type="text" defaultValue={other.join(", ")} placeholder="NL, PT" /></details></fieldset>
      {error && <p className="notice error" role="alert" style={{ marginTop: 16 }}>{error}</p>}
      <div className="stick">{!auto && <button className="btn" disabled={busy}>{busy ? "Зберігаємо…" : "Зберегти умови"}</button>}
        <span aria-live="polite">{n != null && <><b>{n}</b> {plural(n, "вакансія проходить", "вакансії проходять", "вакансій проходять")} ці умови</>}</span>{auto && <span className="muted small">Зберігається саме</span>}</div>
    </form>
  );
}
