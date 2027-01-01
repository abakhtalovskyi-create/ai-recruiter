"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { blocks } from "./pictures";
import { Dots } from "./dots";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

export interface Who { id: string; email: string; stage: string; seen: string; fresh: boolean }
const STAGE: [string, string, string][] = [["registered", msg("only signed up"), msg("Next: upload a CV")], ["cv", msg("gave a CV"), msg("Next: confirm the facts")], ["facts", msg("confirmed the facts"), msg("Next: write a letter")], ["draft", msg("wrote a letter"), msg("Next: send an application")], ["applied", msg("applied"), msg("Next: a reply from a recruiter")], ["interview", msg("at an interview or with an offer"), ""]];

/** Every dot is a person, standing where they stopped. */
export function Path({ people }: { people: Who[] }) {
  const t = useT();
  const router = useRouter(), [on, setOn] = useState<string | null>(null);
  const draw = useMemo(() => blocks(STAGE.map(([k, name]) => ({ key: k, name: t(name), ids: people.filter((p) => p.stage === k).map((p) => p.id), look: () => (k === "interview" ? { fill: "#ffc53d", r: 0.36 } : k === "registered" ? { stroke: "rgba(255,241,210,.75)", r: 0.34 } : { fill: "#9fb0de", r: 0.36 }) })), Math.min(26, Math.max(10, 260 / Math.sqrt(Math.max(1, people.length)))), 130, 4), [people, t]);
  const cur = people.find((p) => p.id === on) ?? people[0], hover = useCallback((id: string | null) => { if (id) setOn(id); }, []);
  return (
    <>
      <Dots draw={draw} scatter={120} minHeight={180} active={cur?.id} onHover={hover} onPick={(id) => router.push(`/admin/users/${id}`)} label={STAGE.map(([k, n]) => `${t(n)}: ${people.filter((p) => p.stage === k).length}`).join(". ")} />
      {cur && <Link className="peek" href={`/admin/users/${cur.id}`}><b>{cur.email}</b><span>{t(STAGE.find(([k]) => k === cur.stage)![1])}</span><span className="small">{t("Last visit {seen}. {stage}", { seen: cur.seen, stage: t(STAGE.find(([k]) => k === cur.stage)![2]) })}</span></Link>}
    </>
  );
}

export interface UserLine { id: string; email: string; headline: string | null; seen: string; age: number; note: string; admin: boolean; blocked: boolean; view: string[] }
const VIEWS: [string, string][] = [["all", msg("All##people")], ["new", msg("New this week")], ["stuck", msg("Stuck")], ["active", msg("Applying")], ["paid", msg("Paying")], ["blocked", msg("Closed##people")]];

export function UsersFrame({ rows, total, children }: { rows: UserLine[]; total: number; children: React.ReactNode }) {
  const t = useT();
  const asked = useSearchParams().get("view"), open = useParams<{ id?: string }>().id, [q, setQ] = useState(""), [view, setView] = useState(VIEWS.some(([k]) => k === asked) ? asked! : "all"), [limit, setLimit] = useState(100);
  const shown = rows.filter((r) => (view === "all" || r.view.includes(view)) && `${r.email} ${r.headline ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className={`split ${open ? "open" : ""}`}>
      <div className="pane-l">
        <div className="tools">
          {open ? <h2 className="vh1" style={{ fontSize: 27 }}>{t("People")}</h2> : <h1>{t("People")}</h1>}
          <div className="row"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Email or job title")} aria-label={t("Search by email or job title")} />
            <select value={view} onChange={(e) => setView(e.target.value)} aria-label={t("Whom to show")}>{VIEWS.map(([k, name]) => <option key={k} value={k}>{t(name)} ({k === "all" ? total : rows.filter((r) => r.view.includes(k)).length})</option>)}</select></div>
        </div>
        <div style={{ paddingTop: 8 }}>{shown.slice(0, limit).map((r) => (
          <Link key={r.id} href={`/admin/users/${r.id}`} scroll={false} className="vac" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }} aria-current={r.id === open ? "true" : undefined}>
            <h3>{r.email}</h3><span className="muted small">{r.seen}</span>
            <small style={{ gridColumn: "1/-1" }}>{r.headline ?? t("No CV")}. <b>{r.note}</b>{r.admin && <> <span className="fresh">{t("admin")}</span></>}{r.blocked && <> <span className="tag bad">{t("closed")}</span></>}</small>
          </Link>
        ))}</div>
        {shown.length > limit && <div style={{ padding: 18 }}><button className="btn ghost sm" onClick={() => setLimit(limit + 100)}>{t("Show more")}</button></div>}
        {!shown.length && <div className="group"><h2>{t("Nobody found")}</h2><p><button className="link" onClick={() => { setQ(""); setView("all"); }}>{t("Show everyone")}</button></p></div>}
      </div>
      <div className="pane-r">{children}</div>
    </div>
  );
}

/** Two stacks of dots a day: who came and who applied. */
export function DaysPicture({ days }: { days: { day: string; label: string; registered: number; applied: number }[] }) {
  const t = useT();
  const max = Math.max(4, ...days.map((d) => Math.max(d.registered, d.applied))), one = Math.max(1, Math.ceil(max / 12));
  const col = (n: number, color: string) => <span className="stack">{Array.from({ length: Math.ceil(n / one) }, (_, i) => <i key={i} style={{ background: color }} />)}</span>;
  return (
    <div>
      <div className="daysp" role="img" aria-label={days.map((d) => t("{label}: {registered} new, {applied} applications", { label: d.label, registered: d.registered, applied: d.applied })).join(". ")}>
        {days.map((d) => <div key={d.day} title={t("{label}: {registered} new, {applied} applications", { label: d.label, registered: d.registered, applied: d.applied })}><span className="stacks">{col(d.registered, "var(--ink)")}{col(d.applied, "var(--sun)")}</span><small>{d.label}</small></div>)}
      </div>
      <p className="small row" style={{ gap: 18, marginTop: 12 }}><span>{rich(t, "{i}new people", { i: <i className="key" style={{ background: "var(--ink)" }} /> })}</span><span>{rich(t, "{i}applications", { i: <i className="key" style={{ background: "var(--sun)" }} /> })}</span>{one > 1 && <span className="muted">{t("one dot is {one}", { one })}</span>}</p>
    </div>
  );
}
