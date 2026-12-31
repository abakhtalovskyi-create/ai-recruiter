"use client";
import { useEffect, useRef, useState } from "react";
import { ROLE_CHOICES, roleRead } from "@air/core/src/profile/roles";
import { plural } from "@air/core/src/text";
import { countPrefs, savePrefs } from "@/app/actions";
import { Icon } from "./icons";
import { useToast } from "./toast";

export interface PrefValues { roles: string[]; seniority: string; english: string; city: string; salary: number | null; workplaces: string[]; auth: string[] }
const COUNTRIES = { UA: "Україна", PL: "Польща", DE: "Німеччина", ES: "Іспанія", CZ: "Чехія", GB: "Велика Британія", US: "США" } as const;
const LEVEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead", manager: "Менеджер" } as const;

/** What to look for, with the number of vacancies changing while the person changes the conditions. */
export function Prefs({ v, auto }: { v: PrefValues; /** While the CV is being read, answers save themselves: the page moves on by itself. */ auto?: boolean }) {
  const form = useRef<HTMLFormElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), toast = useToast(), touched = useRef(false);
  const [n, setN] = useState<{ n: number; examples: string[] } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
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
      <Roles start={v.roles} changed={() => { touched.current = true; count(); }} />
      {n && n.examples.length > 0 && <p className="hint">Наприклад: {n.examples.join("; ")}.</p>}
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
      <div className="stick">{!auto && <button className="btn" disabled={busy}>{busy ? "Зберігаємо…" : "Зберегти"}</button>}
        <span aria-live="polite">{n != null && <><b>{n.n}</b> {plural(n.n, "вакансія", "вакансії", "вакансій")} за цими умовами</>}</span>{auto && <span className="muted small">Зберігається саме</span>}</div>
    </form>
  );
}

const MAX = 5;
/** Job titles as chips: the usual ones to pick, and a field for anything else. */
function Roles({ start, changed }: { start: string[]; changed: () => void }) {
  const [on, setOn] = useState(start.slice(0, MAX)), [q, setQ] = useState(""), [all, setAll] = useState(!start.length), first = useRef(true);
  const cb = useRef(changed); cb.current = changed;
  useEffect(() => { if (first.current) { first.current = false; return; } cb.current(); }, [on]);
  const has = (r: string) => on.some((x) => x.toLowerCase() === r.toLowerCase()), full = on.length >= MAX;
  const put = (r: string) => { const t = r.replace(/,/g, " ").trim().slice(0, 60); if (t && !has(t) && !full) setOn([...on, t]); setQ(""); };
  const near = q.trim().length > 1 ? ROLE_CHOICES.flatMap((f) => f.roles).filter((r) => r.toLowerCase().includes(q.trim().toLowerCase()) && !has(r)).slice(0, 5) : [];
  const wide = on.filter((r) => roleRead(r) === "wide");
  return (
    <fieldset style={{ marginTop: 0 }}><legend>Ким шукаєш роботу</legend>
      <input type="hidden" name="roles" value={on.join(", ")} />
      {on.length > 0 && <div className="picked-roles">{on.map((r) => <button key={r} type="button" aria-label={`Прибрати: ${r}`} onClick={() => setOn(on.filter((x) => x !== r))}>{r}<Icon name="close" size={16} /></button>)}</div>}
      {wide.length > 0 && <p className="notice" style={{ margin: "10px 0 0" }}>«{wide[0]}» звучить надто широко, під неї потрапляє що завгодно. Додай уточнення, наприклад Project Manager або Product Designer.</p>}
      {full ? <p className="hint">П’ять посад це максимум. Прибери одну, щоб додати іншу.</p> : <>
        <div className="row role-add"><input type="text" value={q} onChange={(e) => { e.stopPropagation(); setQ(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); put(q); } }} placeholder="Інша посада, як у вакансіях" aria-label="Додати посаду" autoCapitalize="words" enterKeyHint="done" />
          <button type="button" className="btn ghost" disabled={!q.trim()} onClick={() => put(q)}>Додати</button></div>
        {near.length > 0 && <div className="pills" style={{ marginTop: 10 }}>{near.map((r) => <button key={r} type="button" className="pill" onClick={() => put(r)}>{r}</button>)}</div>}
        {!all ? <button type="button" className="link small" style={{ marginTop: 10 }} onClick={() => setAll(true)}>Обрати зі списку</button>
          : <div className="fields">{ROLE_CHOICES.map((f) => <div key={f.field}><b>{f.field}</b><div className="pills">{f.roles.filter((r) => !has(r)).map((r) => <button key={r} type="button" className="pill" onClick={() => put(r)}>{r}</button>)}</div></div>)}</div>}
      </>}
    </fieldset>
  );
}
