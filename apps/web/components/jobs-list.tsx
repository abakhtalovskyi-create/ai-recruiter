"use client";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TIER_ORDER, TIER_TEXT } from "@air/core/src/verdict";
import { plural } from "@air/core/src/text";
import { jobHref } from "@/lib/href";
import type { Row } from "@/lib/rows";
import { Icon } from "./icons";
import { type Order, OrderCtx } from "./job-room";
import { ReplyMark } from "./reply";
import { Sheet, useSheet } from "./sheet";

const SHOW = { new: "Нові", save: "Збережені", skip: "Приховані" } as const;
const SORT = { best: "Спершу найкращі", reply: "Де відповідають", few: "Менше відгуків", fresh: "Найновіші" } as const;
type Show = keyof typeof SHOW; type Sort = keyof typeof SORT;
const flat = (s: string) => s.toLowerCase();
const PAGE = 60;
const isNarrow = () => matchMedia("(max-width:1180px)").matches;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function JobsFrame({ rows, children }: { rows: Row[]; children: React.ReactNode }) {
  const params = useParams<{ id?: string }>(), path = usePathname(), router = useRouter(), url = useSearchParams(), sorts = useSheet();
  const open = params.id ? decodeURIComponent(params.id) : null;
  const pick = <T extends string>(k: string, of: Record<T, string>, or: T): T => { const v = url.get(k); return v && Object.hasOwn(of, v) ? (v as T) : or; };
  // Filter, order and search live in the address, so Back and a reload bring the same list.
  const show = pick<Show>("show", SHOW, "new"), sort = pick<Sort>("sort", SORT, "best"), [q, setQ] = useState(url.get("q") ?? ""), [limit, setLimit] = useState(PAGE), [seek, setSeek] = useState(!!q);
  const qs = useMemo(() => { const p = new URLSearchParams(); if (show !== "new") p.set("show", show); if (sort !== "best") p.set("sort", sort); if (q.trim()) p.set("q", q.trim()); const s = p.toString(); return s ? `?${s}` : ""; }, [show, sort, q]);
  const put = (o: { show?: Show; sort?: Sort; q?: string }) => {
    const p = new URLSearchParams(), v = { show, sort, q, ...o };
    if (v.show !== "new") p.set("show", v.show); if (v.sort !== "best") p.set("sort", v.sort); if (v.q.trim()) p.set("q", v.q.trim());
    const s = p.toString(); history.replaceState(history.state, "", `${location.pathname}${s ? `?${s}` : ""}`); setLimit(PAGE);
  };
  const box = useRef<HTMLDivElement>(null), right = useRef<HTMLDivElement>(null), at = useRef(0), came = useRef(false);
  const count = useMemo(() => ({ new: rows.filter((r) => !r.decision && !r.sent).length, save: rows.filter((r) => (r.decision === "save" || r.decision === "apply") && !r.sent).length, skip: rows.filter((r) => r.decision === "skip").length }), [rows]);
  const shown = useMemo(() => {
    const words = flat(q).split(/\s+/).filter(Boolean);
    const f = rows.filter((r) => (r.id === open && show === "new" && !q) || ((show === "new" ? !r.decision && !r.sent : show === "save" ? (r.decision === "save" || r.decision === "apply") && !r.sent : r.decision === "skip")
      && words.every((w) => flat(`${r.title} ${r.company}`).includes(w))));
    if (sort === "reply") return [...f].sort((a, b) => b.level - a.level || b.score - a.score);
    if (sort === "few") return [...f].sort((a, b) => (a.apps ?? 1e6) - (b.apps ?? 1e6));
    if (sort === "fresh") return [...f].sort((a, b) => a.age - b.age);
    return f;
  }, [rows, q, show, sort, open]);
  const groups = useMemo(() => (sort === "best" ? TIER_ORDER.map((t) => ({ t, rows: shown.filter((r) => r.tier === t) })).filter((g) => g.rows.length) : [{ t: null, rows: shown }]), [shown, sort]);
  const line = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const first = open || path !== "/app/jobs" ? null : rows.find((r) => !r.decision && !r.sent)?.id ?? rows[0]?.id;

  // On a phone the list and the vacancy take turns on one page: each keeps its own place.
  useIso(() => {
    right.current?.scrollTo(0, 0);
    if (!isNarrow()) return;
    if (!open) { came.current = false; scrollTo(0, at.current); } else if (!location.hash) scrollTo(0, 0);
  }, [open]);

  const goTo = useCallback((id: string) => {
    const href = jobHref(id) + qs, i = line.findIndex((r) => r.id === id);
    if (i >= limit) setLimit(i + PAGE);
    if (open && isNarrow()) router.replace(href, { scroll: false }); else router.push(href, { scroll: false });
    setTimeout(() => box.current?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }), 0);
  }, [line, limit, open, qs, router]);
  const order = useMemo<Order>(() => {
    const i = line.findIndex((r) => r.id === (open ?? first));
    return {
      at: i, total: line.length, hasNext: i < line.length - 1,
      step: (by) => { const r = line[i < 0 ? 0 : i + by]; if (r) goTo(r.id); },
      onward: () => { const r = [...line.slice(i + 1), ...line.slice(0, Math.max(0, i))].find((x) => !x.decision && !x.sent); if (r) goTo(r.id); else router.push(`/app/jobs${qs}`); },
      toList: () => { if (came.current) router.back(); else router.push(`/app/jobs${qs}`, { scroll: false }); },
    };
  }, [line, open, first, goTo, qs, router]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || document.querySelector("dialog[open]")) return;
      const step = e.code === "KeyJ" ? 1 : e.code === "KeyK" ? -1 : 0;
      if (step) { e.preventDefault(); order.step(step); }
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [order]);
  let left = limit;
  return (
    <div className={`split ${open ? "open" : ""}`}>
      <div className="pane-l" ref={box}>
        {open ? <h2 className="vh1 list-h">Вакансії</h2> : <h1 className="list-h">Вакансії</h1>}
        <div className="tools">
          <div className={`row find ${seek ? "on" : ""}`}><input type="search" value={q} onChange={(e) => { setQ(e.target.value); put({ q: e.target.value }); }} placeholder="Посада або компанія" aria-label="Пошук за посадою або компанією" />
            <select className="only-wide" value={sort} onChange={(e) => put({ sort: e.target.value as Sort })} aria-label="Порядок">{Object.entries(SORT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>
          <div className="row"><div className="seg" role="group" aria-label="Які вакансії показати">{Object.entries(SHOW).map(([k, t]) => <button key={k} aria-pressed={show === k} onClick={() => put({ show: k as Show })}>{t} <span className="muted">{count[k as Show]}</span></button>)}</div>
            <button className="btn quiet icon only-phone" aria-label={seek ? "Сховати пошук" : "Шукати у списку"} aria-expanded={seek} onClick={() => { if (seek) { setQ(""); put({ q: "" }); } setSeek(!seek); if (!seek) setTimeout(() => box.current?.querySelector("input")?.focus(), 0); }}><Icon name={seek ? "close" : "search"} /></button>
            <button className="btn quiet icon only-phone" aria-label={`Порядок: ${SORT[sort]}`} onClick={sorts.open}><Icon name="sort" /></button></div>
        </div>
        {groups.map(({ t, rows: g }) => {
          const part = g.slice(0, Math.max(0, left)); left -= part.length;
          return part.length > 0 && (
            <section key={t ?? "all"} aria-label={t ? TIER_TEXT[t].title : "Вакансії"}>
              {t ? <div className="group"><h2>{TIER_TEXT[t].title}, {g.length}</h2><p>{TIER_TEXT[t].hint}</p></div> : <div style={{ height: 10 }} />}
              {part.map((r) => (
                <Link key={r.id} data-id={r.id} href={jobHref(r.id) + qs} scroll={false} onClick={() => { if (!open) { at.current = scrollY; came.current = true; } }} className={`vac ${r.id === first ? "first" : ""}`} aria-current={r.id === open ? "true" : undefined}>
                  <ReplyMark level={r.level} />
                  <h3>{r.title}</h3><span className="pay">{r.pay}</span>
                  <small>{r.company}, {r.where}</small>
                  <small><b>{r.line}</b>. {r.fit} {r.age < 1 && <span className="fresh">нова</span>}{r.sent && <span className="fresh">надіслано</span>}</small>
                </Link>
              ))}
            </section>
          );
        })}
        {shown.length > limit && <div style={{ padding: 18 }}><button className="btn ghost" onClick={() => setLimit(limit + PAGE)}>Показати ще {Math.min(PAGE, shown.length - limit)}</button></div>}
        {!shown.length && (
          <div className="group" style={{ paddingTop: 28 }}>
            <h2>{q ? "Такого не знайшли" : show === "new" ? "Нових під твої умови немає" : "Тут поки порожньо"}</h2>
            <p>{q ? <button className="link" onClick={() => { setQ(""); put({ q: "" }); }}>Очистити пошук</button> : show === "new" ? <>Додай суміжну посаду або формат <Link href="/app/profile">у профілі</Link>.</> : show === "save" ? "Зберігай вакансії, до яких хочеш повернутися." : "Сюди потрапляє те, що ти позначаєш «Не те»."}</p>
          </div>
        )}
        <p className="muted small" style={{ padding: "8px 18px 24px" }}>{shown.length} {plural(shown.length, "вакансія", "вакансії", "вакансій")}.<span className="only-wide"> Клавіші J і K гортають список.</span></p>
        <Sheet s={sorts} label="Порядок" className="more"><h2>Що спершу</h2><div>{Object.entries(SORT).map(([k, t]) => <button key={k} aria-pressed={sort === k} onClick={() => sorts.close(() => put({ sort: k as Sort }))}>{t}{sort === k && <Icon name="check" />}</button>)}</div></Sheet>
      </div>
      <div className="pane-r" ref={right}><OrderCtx.Provider value={order}>{children}</OrderCtx.Provider></div>
    </div>
  );
}
