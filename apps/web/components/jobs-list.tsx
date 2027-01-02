"use client";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TIER_ORDER, TIER_TEXT } from "@air/core/src/verdict";
import { jobHref } from "@/lib/href";
import type { Row } from "@/lib/rows";
import { Icon } from "./icons";
import { type Order, OrderCtx } from "./job-room";
import { ReplyMark } from "./reply";
import { Sheet, useSheet } from "./sheet";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

const SHOW = { new: msg("New"), save: msg("Saved##jobs"), skip: msg("Hidden") } as const;
const SORT = { best: msg("Best first"), reply: msg("Where they answer"), few: msg("Fewer applicants"), fresh: msg("Newest") } as const;
type Show = keyof typeof SHOW; type Sort = keyof typeof SORT;
const flat = (s: string) => s.toLowerCase();
const PAGE = 60;
const isNarrow = () => matchMedia("(max-width:1180px)").matches;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function JobsFrame({ rows, children }: { rows: Row[]; children: React.ReactNode }) {
  const t = useT();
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
        {open ? <h2 className="vh1 list-h">{t("Jobs")}</h2> : <h1 className="list-h">{t("Jobs")}</h1>}
        <div className="tools">
          <div className={`row find ${seek ? "on" : ""}`}><input type="search" value={q} onChange={(e) => { setQ(e.target.value); put({ q: e.target.value }); }} placeholder={t("Job title or company")} aria-label={t("Search by job title or company")} />
            <select className="only-wide" value={sort} onChange={(e) => put({ sort: e.target.value as Sort })} aria-label={t("Order")}>{Object.entries(SORT).map(([k, name]) => <option key={k} value={k}>{t(name)}</option>)}</select></div>
          <div className="row"><div className="seg" role="group" aria-label={t("Which jobs to show")}>{Object.entries(SHOW).map(([k, name]) => <button key={k} aria-pressed={show === k} onClick={() => put({ show: k as Show })}>{t(name)} <span className="muted">{count[k as Show]}</span></button>)}</div>
            <button className="btn quiet icon only-phone" aria-label={seek ? t("Hide search") : t("Search the list")} aria-expanded={seek} onClick={() => { if (seek) { setQ(""); put({ q: "" }); } setSeek(!seek); if (!seek) setTimeout(() => box.current?.querySelector("input")?.focus(), 0); }}><Icon name={seek ? "close" : "search"} /></button>
            <button className="btn quiet icon only-phone" aria-label={t("Order: {sort}", { sort: t(SORT[sort]) })} onClick={sorts.open}><Icon name="sort" /></button></div>
        </div>
        {groups.map(({ t: tier, rows: g }) => {
          const part = g.slice(0, Math.max(0, left)); left -= part.length;
          return part.length > 0 && (
            <section key={tier ?? "all"} aria-label={tier ? t(TIER_TEXT[tier].title) : t("Jobs")}>
              {tier ? <div className="group"><h2>{t(TIER_TEXT[tier].title)}, {g.length}</h2><p>{t(TIER_TEXT[tier].hint)}</p></div> : <div style={{ height: 10 }} />}
              {part.map((r) => (
                <Link key={r.id} data-id={r.id} href={jobHref(r.id) + qs} scroll={false} onClick={() => { if (!open) { at.current = scrollY; came.current = true; } }} className={`vac ${r.id === first ? "first" : ""}`} aria-current={r.id === open ? "true" : undefined}>
                  <ReplyMark level={r.level} by={r.by} />
                  <h3>{r.title}</h3>
                  <small>{r.company}, {r.where}</small>{r.pay && <span className="pay">{r.pay}</span>}
                  <small><b>{r.line}</b>. {r.fit} {r.age < 1 && <span className="fresh">{t("new")}</span>}{r.friend && <span className="fresh friend">{t("{name} works there", { name: r.friend })}</span>} {r.sent && <span className="fresh">{t("sent")}</span>}</small>
                </Link>
              ))}
            </section>
          );
        })}
        {shown.length > limit && <div style={{ padding: 18 }}><button className="btn ghost" onClick={() => setLimit(limit + PAGE)}>{t("Show {limit} more", { limit: Math.min(PAGE, shown.length - limit) })}</button></div>}
        {!shown.length && (
          <div className="group" style={{ paddingTop: 28 }}>
            <h2>{q ? t("Nothing like that found") : show === "new" ? t("Nothing new for your conditions") : t("Nothing here yet")}</h2>
            <p>{q ? <button className="link" onClick={() => { setQ(""); put({ q: "" }); }}>{t("Clear the search")}</button> : show === "new" ? <>{rich(t, "Add a neighbouring job title or way of working <a>in your profile</a>.", { a: (c) => <Link href="/app/profile">{c}</Link> })}</> : show === "save" ? t("Save the jobs you want to come back to.") : t("What you mark “Not for me” goes here.")}</p>
          </div>
        )}
        <p className="muted small" style={{ padding: "8px 18px 24px" }}>{shown.length} {t("{shown, plural, one{job} other{jobs}}", { shown: shown.length })}.<span className="only-wide">{t("The J and K keys move through the list.")}</span></p>
        <Sheet s={sorts} label={t("Order")} className="more"><h2>{t("What comes first")}</h2><div>{Object.entries(SORT).map(([k, name]) => <button key={k} aria-pressed={sort === k} onClick={() => sorts.close(() => put({ sort: k as Sort }))}>{t(name)}{sort === k && <Icon name="check" />}</button>)}</div></Sheet>
      </div>
      <div className="pane-r" ref={right}><OrderCtx.Provider value={order}>{children}</OrderCtx.Provider></div>
    </div>
  );
}
