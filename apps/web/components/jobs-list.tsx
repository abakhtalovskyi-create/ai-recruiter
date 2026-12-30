"use client";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { TIER_ORDER, TIER_TEXT } from "@air/core/src/verdict";
import { plural } from "@air/core/src/text";
import { jobHref } from "@/lib/href";
import type { Row } from "@/lib/rows";
import { ReplyMark } from "./reply";

const SHOW = { new: "Нові", save: "Збережені", skip: "Приховані" } as const;
const SORT = { best: "Спершу варті", reply: "Де відповідають", few: "Менше відгуків", fresh: "Найновіші" } as const;
type Show = keyof typeof SHOW; type Sort = keyof typeof SORT;
const flat = (s: string) => s.toLowerCase();


export function JobsFrame({ rows, children }: { rows: Row[]; children: React.ReactNode }) {
  const params = useParams<{ id?: string }>(), path = usePathname(), router = useRouter();
  const open = params.id ? decodeURIComponent(params.id) : null;
  const [q, setQ] = useState(""), [show, setShow] = useState<Show>("new"), [sort, setSort] = useState<Sort>("best"), [limit, setLimit] = useState(60);
  const list = rows;
  const box = useRef<HTMLDivElement>(null), right = useRef<HTMLDivElement>(null);
  const count = useMemo(() => ({ new: list.filter((r) => !r.decision && !r.sent).length, save: list.filter((r) => (r.decision === "save" || r.decision === "apply") && !r.sent).length, skip: list.filter((r) => r.decision === "skip").length }), [list]);
  const shown = useMemo(() => {
    const words = flat(q).split(/\s+/).filter(Boolean);
    const f = list.filter((r) => (r.id === open && show === "new" && !q) || ((show === "new" ? !r.decision && !r.sent : show === "save" ? (r.decision === "save" || r.decision === "apply") && !r.sent : r.decision === "skip")
      && words.every((w) => flat(`${r.title} ${r.company}`).includes(w))));
    if (sort === "reply") return [...f].sort((a, b) => b.level - a.level || b.score - a.score);
    if (sort === "few") return [...f].sort((a, b) => (a.apps ?? 1e6) - (b.apps ?? 1e6));
    if (sort === "fresh") return [...f].sort((a, b) => a.age - b.age);
    return f;
  }, [list, q, show, sort, open]);
  const groups = useMemo(() => (sort === "best" ? TIER_ORDER.map((t) => ({ t, rows: shown.filter((r) => r.tier === t) })).filter((g) => g.rows.length) : [{ t: null, rows: shown }]), [shown, sort]);
  const order = useMemo(() => groups.flatMap((g) => g.rows).slice(0, limit), [groups, limit]);
  useEffect(() => { right.current?.scrollTo(0, 0); }, [path]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || document.querySelector("dialog[open]")) return;
      const step = e.code === "KeyJ" ? 1 : e.code === "KeyK" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const i = order.findIndex((r) => r.id === (open ?? order[0]?.id)), next = order[i < 0 ? 0 : i + step];
      if (next) { router.push(jobHref(next.id), { scroll: false }); box.current?.querySelector(`[data-id="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: "nearest" }); }
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [order, open, router]);
  let left = limit;
  const first = open || path !== "/app/jobs" ? null : list.find((r) => !r.decision && !r.sent)?.id ?? list[0]?.id;
  return (
    <div className={`split ${open ? "open" : ""}`}>
      <div className="pane-l" ref={box}>
        <div className="tools">
          {open ? <h2 className="vh1" style={{ fontSize: 27 }}>Вакансії</h2> : <h1>Вакансії</h1>}
          <div className="row"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Посада або компанія" aria-label="Пошук за посадою або компанією" />
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Порядок">{Object.entries(SORT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>
          <div className="row"><div className="seg" role="group" aria-label="Які вакансії показати" style={{ flex: 1 }}>{Object.entries(SHOW).map(([k, t]) => <button key={k} aria-pressed={show === k} onClick={() => { setShow(k as Show); setLimit(60); }}>{t} <span className="muted">{count[k as Show]}</span></button>)}</div></div>
        </div>
        {groups.map(({ t, rows: g }) => {
          const part = g.slice(0, Math.max(0, left)); left -= part.length;
          return part.length > 0 && (
            <section key={t ?? "all"} aria-label={t ? TIER_TEXT[t].title : "Вакансії"}>
              {t ? <div className="group"><h2>{TIER_TEXT[t].title}, {g.length}</h2><p>{TIER_TEXT[t].hint}</p></div> : <div style={{ height: 10 }} />}
              {part.map((r) => (
                <Link key={r.id} data-id={r.id} href={jobHref(r.id)} scroll={false} className={`vac ${r.id === first ? "first" : ""}`} aria-current={r.id === open ? "true" : undefined}>
                  <ReplyMark level={r.level} />
                  <h3>{r.title}</h3><span className="pay">{r.pay}</span>
                  <small>{r.company}, {r.where}</small>
                  <small><b>{r.line}</b>{r.gaps && `. Бракує: ${r.gaps}`} {r.age < 1 && <span className="fresh">нова</span>}{r.sent && <span className="fresh">надіслано</span>}</small>
                </Link>
              ))}
            </section>
          );
        })}
        {shown.length > limit && <div style={{ padding: 18 }}><button className="btn ghost" onClick={() => setLimit(limit + 60)}>Показати ще {Math.min(60, shown.length - limit)}</button></div>}
        {!shown.length && (
          <div className="group" style={{ paddingTop: 28 }}>
            <h2>{q ? "Такого не знайшли" : show === "new" ? "Нових під твої умови немає" : "Тут поки порожньо"}</h2>
            <p>{q ? <button className="link" onClick={() => setQ("")}>Очистити пошук</button> : show === "new" ? <>Додай суміжну посаду або формат <Link href="/app/profile">у профілі</Link>.</> : show === "save" ? "Зберігай вакансії, до яких хочеш повернутися." : "Сюди потрапляє те, що ти позначаєш «Не те»."}</p>
          </div>
        )}
        <p className="muted small" style={{ padding: "8px 18px 24px" }}>{shown.length} {plural(shown.length, "вакансія", "вакансії", "вакансій")}. Клавіші J і K гортають список.</p>
      </div>
      <div className="pane-r" ref={right}>{children}</div>
    </div>
  );
}
