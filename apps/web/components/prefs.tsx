"use client";
import { useEffect, useRef, useState } from "react";
import { ROLE_CHOICES, roleRead } from "@air/core/src/profile/roles";
import { countPrefs, savePrefs } from "@/app/actions";
import { Icon } from "./icons";
import { useToast } from "./toast";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

export interface PrefValues { roles: string[]; seniority: string; english: string; speeches: string[]; city: string; salary: number | null; /** What the salary is counted in, and by which period people of this country name it. */ currency: string; yearly: boolean; workplaces: string[]; auth: string[] }
/** Lists that the server writes, so that country names are the same in every browser. */
export interface PrefLists { countries: [string, string][]; currencies: string[]; speeches: Record<string, string> }
const LEVEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead", manager: msg("Manager") } as const;

/** What to look for, with the number of vacancies changing while the person changes the conditions. */
export function Prefs({ v, lists, auto }: { v: PrefValues; lists: PrefLists; /** While the CV is being read, answers save themselves: the page moves on by itself. */ auto?: boolean }) {
  const t = useT();
  const form = useRef<HTMLFormElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), toast = useToast(), touched = useRef(false);
  const [n, setN] = useState<{ n: number; examples: string[] } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const count = () => { clearTimeout(timer.current); timer.current = setTimeout(async () => { if (!form.current) return;
    const fd = new FormData(form.current); setN(await countPrefs(fd).catch(() => null)); if (auto && touched.current) await savePrefs(fd).catch(() => null); }, 300); };
  useEffect(() => { count(); return () => clearTimeout(timer.current); }, []);
  const changed = () => { touched.current = true; count(); };
  const pills = (name: string, all: Record<string, string>, on: string[], type: "checkbox" | "radio" = "checkbox") => (
    <div className="pills">{Object.entries(all).map(([k, text]) => <label key={k}><input type={type} name={name} value={k} defaultChecked={on.includes(k)} /><span>{text}</span></label>)}</div>
  );
  return (
    <form ref={form} onChange={() => { touched.current = true; count(); }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      const r = await savePrefs(new FormData(e.currentTarget)).catch(() => ({ error: t("We couldn’t save it. Check your internet connection.") }));
      setBusy(false);
      if (r.error) setError(r.error); else toast(t("Saved, the jobs are already recounted"));
    }}>
      <Roles start={v.roles} changed={changed} />
      {n && n.examples.length > 0 && <p className="hint">{t("For example: {examples}.", { examples: n.examples.join("; ") })}</p>}
      <fieldset><legend>{t("Level")}</legend>{pills("seniority", { ...Object.fromEntries(Object.entries(LEVEL).map(([k, name]) => [k, t(name)])), "": t("I don’t know") }, [v.seniority], "radio")}</fieldset>
      <fieldset><legend>{t("Way of working")}</legend>{pills("workplace", { remote: t("Remote"), hybrid: t("Hybrid"), onsite: t("Office") }, v.workplaces)}</fieldset>
      <fieldset><legend>{t("English")}</legend>{pills("english", { A1: "A1", A2: "A2", B1: "B1", B2: "B2", C1: "C1", C2: "C2", "": t("I don’t know") }, [v.english], "radio")}</fieldset>
      <Picks name="speech" legend={t("Other languages you can work in")} start={v.speeches} all={Object.entries(lists.speeches)} quick={[]} placeholder={t("Start typing a language")} label={t("Add a language")}
        hint={t("Some jobs are written in the local language. You’ll see those in the languages you add here.")} changed={changed} />
      <div className="grid2">
        <div><label htmlFor="salary">{t("Pay, at least")}</label><div className="pay-in"><input id="salary" name="salary" type="number" inputMode="numeric" min="0" step="any" defaultValue={v.salary ?? ""} placeholder={t("Any")} />
          <select name="currency" aria-label={t("Currency")} defaultValue={v.currency}>{lists.currencies.map((c) => <option key={c}>{c}</option>)}</select>
          <select name="period" aria-label={t("Period")} defaultValue={v.yearly ? "year" : "month"}><option value="month">{t("a month##pay")}</option><option value="year">{t("a year##pay")}</option></select></div></div>
        <div><label htmlFor="city">{t("City")}</label><input id="city" name="city" type="text" defaultValue={v.city} placeholder={t("Berlin")} aria-describedby="city-hint" /><p className="hint" id="city-hint">{t("Hybrid and office jobs will be from this city only. Leave it empty if you can move.")}</p></div>
      </div>
      <Picks name="auth" legend={t("Where you can work legally")} start={v.auth} all={lists.countries} quick={[["EU", t("Any EU country")]]} placeholder={t("Start typing a country")} label={t("Add a country")}
        hint={t("A citizenship, a residence permit or a work visa you already have. Jobs open to the whole world are shown anyway.")} changed={changed} />
      {error && <p className="notice error" role="alert" style={{ marginTop: 16 }}>{error}</p>}
      <div className="stick">{!auto && <button className="btn" disabled={busy}>{busy ? t("Saving…") : t("Save")}</button>}
        <span aria-live="polite">{n != null && <>{rich(t, "<b>{n}</b> {n, plural, one{job} other{jobs}} for these conditions", { b: (c) => <b>{c}</b>, n: n.n })}</>}</span>{auto && <span className="muted small">{t("Saves by itself")}</span>}</div>
    </form>
  );
}

const NEAR = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Countries or languages as chips, found by typing. */
function Picks({ name, legend, start, all, quick, placeholder, label, hint, changed }: { name: string; legend: string; start: string[]; all: [string, string][]; /** Offered before anything is typed. */ quick: [string, string][]; placeholder: string; label: string; hint: string; changed: () => void }) {
  const t = useT(), [on, setOn] = useState(start), [q, setQ] = useState(""), first = useRef(true), cb = useRef(changed); cb.current = changed;
  useEffect(() => { if (first.current) { first.current = false; return; } cb.current(); }, [on]);
  const say = (c: string) => [...quick, ...all].find(([x]) => x === c)?.[1] ?? c;
  const put = (c: string) => { if (!on.includes(c)) setOn([...on, c]); setQ(""); };
  const s = NEAR(q.trim()), left = (l: [string, string][]) => l.filter(([c]) => !on.includes(c)), near = s.length > 1 ? left([...quick, ...all]).filter(([c, n]) => NEAR(n).includes(s) || c.toLowerCase() === s).slice(0, 6) : q ? [] : left(quick);
  return (
    <fieldset><legend>{legend}</legend>
      {on.map((c) => <input key={c} type="hidden" name={name} value={c} />)}
      {on.length > 0 && <div className="picked-roles">{on.map((c) => <button key={c} type="button" aria-label={t("Remove: {r}", { r: say(c) })} onClick={() => setOn(on.filter((x) => x !== c))}>{say(c)}<Icon name="close" size={16} /></button>)}</div>}
      <div className="row role-add"><input type="text" value={q} onChange={(e) => { e.stopPropagation(); setQ(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (near[0]) put(near[0][0]); } }} placeholder={placeholder} aria-label={label} autoComplete="off" enterKeyHint="done" /></div>
      {near.length > 0 && <div className="pills" style={{ marginTop: 10 }}>{near.map(([c, n]) => <button key={c} type="button" className="pill" onClick={() => put(c)}>{n}</button>)}</div>}
      <p className="hint">{hint}</p>
    </fieldset>
  );
}

const MAX = 5;
/** Job titles as chips: the usual ones to pick, and a field for anything else. */
function Roles({ start, changed }: { start: string[]; changed: () => void }) {
  const t = useT();
  const [on, setOn] = useState(start.slice(0, MAX)), [q, setQ] = useState(""), [all, setAll] = useState(!start.length), first = useRef(true);
  const cb = useRef(changed); cb.current = changed;
  useEffect(() => { if (first.current) { first.current = false; return; } cb.current(); }, [on]);
  const has = (r: string) => on.some((x) => x.toLowerCase() === r.toLowerCase()), full = on.length >= MAX;
  const put = (r: string) => { const x = r.replace(/,/g, " ").trim().slice(0, 60); if (x && !has(x) && !full) setOn([...on, x]); setQ(""); };
  const near = q.trim().length > 1 ? ROLE_CHOICES.flatMap((f) => f.roles).filter((r) => r.toLowerCase().includes(q.trim().toLowerCase()) && !has(r)).slice(0, 5) : [];
  const wide = on.filter((r) => roleRead(r) === "wide");
  return (
    <fieldset style={{ marginTop: 0 }}><legend>{t("What job are you looking for")}</legend>
      <input type="hidden" name="roles" value={on.join(", ")} />
      {on.length > 0 && <div className="picked-roles">{on.map((r) => <button key={r} type="button" aria-label={t("Remove: {r}", { r })} onClick={() => setOn(on.filter((x) => x !== r))}>{r}<Icon name="close" size={16} /></button>)}</div>}
      {wide.length > 0 && <p className="notice" style={{ margin: "10px 0 0" }}>{t("“{wide}” is too wide, anything can match it. Add a detail, for example Project Manager or Product Designer.", { wide: wide[0]! })}</p>}
      {full ? <p className="hint">{t("Five job titles is the most. Remove one to add another.")}</p> : <>
        <div className="row role-add"><input type="text" value={q} onChange={(e) => { e.stopPropagation(); setQ(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); put(q); } }} placeholder={t("Another title, as jobs write it")} aria-label={t("Add a job title")} autoCapitalize="words" enterKeyHint="done" />
          <button type="button" className="btn ghost" disabled={!q.trim()} onClick={() => put(q)}>{t("Add")}</button></div>
        {near.length > 0 && <div className="pills" style={{ marginTop: 10 }}>{near.map((r) => <button key={r} type="button" className="pill" onClick={() => put(r)}>{r}</button>)}</div>}
        {!all ? <button type="button" className="link small" style={{ marginTop: 10 }} onClick={() => setAll(true)}>{t("Choose from the list")}</button>
          : <div className="fields">{ROLE_CHOICES.map((f) => <div key={f.field}><b>{t(f.field)}</b><div className="pills">{f.roles.filter((r) => !has(r)).map((r) => <button key={r} type="button" className="pill" onClick={() => put(r)}>{r}</button>)}</div></div>)}</div>}
      </>}
    </fieldset>
  );
}
