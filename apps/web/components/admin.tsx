"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { blocks } from "./pictures";
import { Dots } from "./dots";

export interface Who { id: string; email: string; stage: string; seen: string; fresh: boolean }
const STAGE: [string, string, string][] = [["registered", "лише зареєструвалися", "Далі: завантажити резюме"], ["cv", "дали резюме", "Далі: підтвердити факти"], ["facts", "підтвердили факти", "Далі: скласти відгук"], ["draft", "склали відгук", "Далі: подати заявку"], ["applied", "подалися", "Далі: відповідь рекрутера"], ["interview", "на інтерв’ю або з офером", ""]];

/** Every dot is a person, standing where they stopped. */
export function Path({ people }: { people: Who[] }) {
  const router = useRouter(), [on, setOn] = useState<string | null>(null);
  const draw = useMemo(() => blocks(STAGE.map(([k, name]) => ({ key: k, name, ids: people.filter((p) => p.stage === k).map((p) => p.id), look: () => (k === "interview" ? { fill: "#00754f", r: 0.36 } : k === "registered" ? { stroke: "rgba(29,21,34,.5)", r: 0.34 } : { fill: "rgba(29,21,34,.72)", r: 0.36 }) })), Math.min(26, Math.max(10, 260 / Math.sqrt(Math.max(1, people.length)))), 130, 4), [people]);
  const cur = people.find((p) => p.id === on) ?? people[0], hover = useCallback((id: string | null) => { if (id) setOn(id); }, []);
  return (
    <>
      <Dots draw={draw} scatter={120} minHeight={180} active={cur?.id} onHover={hover} onPick={(id) => router.push(`/admin/users/${id}`)} label={STAGE.map(([k, n]) => `${n}: ${people.filter((p) => p.stage === k).length}`).join(". ")} />
      {cur && <Link className="peek" href={`/admin/users/${cur.id}`}><b>{cur.email}</b><span>{STAGE.find(([k]) => k === cur.stage)![1]}</span><span className="small">Заходили {cur.seen}. {STAGE.find(([k]) => k === cur.stage)![2]}</span></Link>}
    </>
  );
}

export interface UserLine { id: string; email: string; headline: string | null; seen: string; age: number; note: string; admin: boolean; blocked: boolean; view: string[] }
const VIEWS: [string, string][] = [["all", "Усі"], ["new", "Нові за тиждень"], ["stuck", "Застрягли"], ["active", "Подаються"], ["paid", "Платні"], ["blocked", "Закриті"]];

export function UsersFrame({ rows, total, children }: { rows: UserLine[]; total: number; children: React.ReactNode }) {
  const asked = useSearchParams().get("view"), open = useParams<{ id?: string }>().id, [q, setQ] = useState(""), [view, setView] = useState(VIEWS.some(([k]) => k === asked) ? asked! : "all"), [limit, setLimit] = useState(100);
  const shown = rows.filter((r) => (view === "all" || r.view.includes(view)) && `${r.email} ${r.headline ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className={`split ${open ? "open" : ""}`}>
      <div className="pane-l">
        <div className="tools">
          {open ? <h2 className="vh1" style={{ fontSize: 27 }}>Люди</h2> : <h1>Люди</h1>}
          <div className="row"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Пошта або посада" aria-label="Пошук за поштою або посадою" />
            <select value={view} onChange={(e) => setView(e.target.value)} aria-label="Кого показати">{VIEWS.map(([k, t]) => <option key={k} value={k}>{t} ({k === "all" ? total : rows.filter((r) => r.view.includes(k)).length})</option>)}</select></div>
        </div>
        <div style={{ paddingTop: 8 }}>{shown.slice(0, limit).map((r) => (
          <Link key={r.id} href={`/admin/users/${r.id}`} scroll={false} className="vac" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }} aria-current={r.id === open ? "true" : undefined}>
            <h3>{r.email}</h3><span className="muted small">{r.seen}</span>
            <small style={{ gridColumn: "1/-1" }}>{r.headline ?? "Без резюме"}. <b>{r.note}</b>{r.admin && <> <span className="fresh">адмін</span></>}{r.blocked && <> <span className="tag bad">закрито</span></>}</small>
          </Link>
        ))}</div>
        {shown.length > limit && <div style={{ padding: 18 }}><button className="btn ghost sm" onClick={() => setLimit(limit + 100)}>Показати ще</button></div>}
        {!shown.length && <div className="group"><h2>Нікого не знайшли</h2><p><button className="link" onClick={() => { setQ(""); setView("all"); }}>Показати всіх</button></p></div>}
      </div>
      <div className="pane-r">{children}</div>
    </div>
  );
}

/** Two stacks of dots a day: who came and who applied. */
export function DaysPicture({ days }: { days: { day: string; label: string; registered: number; applied: number }[] }) {
  const max = Math.max(4, ...days.map((d) => Math.max(d.registered, d.applied))), one = Math.max(1, Math.ceil(max / 12));
  const col = (n: number, color: string) => <span className="stack">{Array.from({ length: Math.ceil(n / one) }, (_, i) => <i key={i} style={{ background: color }} />)}</span>;
  return (
    <div>
      <div className="daysp" role="img" aria-label={days.map((d) => `${d.label}: нових ${d.registered}, заявок ${d.applied}`).join(". ")}>
        {days.map((d) => <div key={d.day} title={`${d.label}: нових ${d.registered}, заявок ${d.applied}`}><span className="stacks">{col(d.registered, "var(--ink)")}{col(d.applied, "var(--sun)")}</span><small>{d.label}</small></div>)}
      </div>
      <p className="small row" style={{ gap: 18, marginTop: 12 }}><span><i className="key" style={{ background: "var(--ink)" }} />нові люди</span><span><i className="key" style={{ background: "var(--sun)" }} />заявки</span>{one > 1 && <span className="muted">одна крапка дорівнює {one}</span>}</p>
    </div>
  );
}
