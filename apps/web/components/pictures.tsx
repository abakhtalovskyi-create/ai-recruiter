"use client";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { LIGHT_NAME, type ReplyLevel, TIER_ORDER } from "@air/core/src/verdict";
import { jobHref } from "@/lib/href";
import type { Row } from "@/lib/rows";
import { type Dot, Dots, type Mark, type Picture } from "./dots";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

type Look = (id: string) => Omit<Dot, "id" | "x" | "y" | "r"> & { r?: number };
/** A vacancy is a window. */
const lit = (l: ReplyLevel) => ({ light: l, r: 0.3 });

const sized = (t: ReturnType<Look>, p: number) => ({ ...t, r: p * (t.r ?? 0.34) });

/** Blocks of dots side by side, each with its number; on a narrow screen they go one under another. */
export function blocks(groups: { key: string; ids: string[]; name: string; look: Look; n?: number }[], pitch: number, minW = 118, low = 5, high = 16) {
  return (w: number): Picture => {
    const g = groups.filter((x) => x.ids.length), dots: Dot[] = [], marks: Mark[] = [], total = g.reduce((a, x) => a + x.ids.length, 0);
    // Side by side only where every label gets its own width; otherwise nothing below could ever fit.
    if (w < Math.max(620, g.length * minW + (g.length - 1) * 28)) {
      let y = 0; const p = Math.min(pitch, Math.max(9, Math.sqrt((w * 260) / Math.max(1, total)))), cols = Math.floor(w / p);
      for (const x of g) {
        marks.push({ key: x.key, x: 0, y, w, node: <><b>{x.n ?? x.ids.length}</b><span>{x.name}</span></> }); y += x.name.length * 7.4 > w ? 76 : 56;
        x.ids.forEach((id, i) => dots.push({ id, x: (i % cols) * p + p / 2, y: y + Math.floor(i / cols) * p + p / 2, ...sized(x.look(id), p) }));
        y += Math.ceil(x.ids.length / cols) * p + 20;
      }
      return { height: y, dots, marks };
    }
    const head = 82; let p = pitch, rows = low, width: number[] = [];
    for (rows = low; ; rows++) {
      width = g.map((x) => Math.max(minW, Math.ceil(x.ids.length / rows) * p));
      if (width.reduce((a, b) => a + b, 0) + (g.length - 1) * 28 <= w) break;
      if (rows > high) { p *= 0.9; rows = low; }
    }
    // What is left over goes between the groups, so the picture fills its sheet.
    const gap = 28 + (g.length > 1 ? Math.min(90, (w - width.reduce((a, b) => a + b, 0) - (g.length - 1) * 28) / g.length) : 0);
    let x0 = 0;
    g.forEach((x, k) => {
      marks.push({ key: x.key, x: x0, y: 0, w: width[k]! + gap - 28, node: <><b>{x.n ?? x.ids.length}</b><span>{x.name}</span></> });
      x.ids.forEach((id, i) => dots.push({ id, x: x0 + Math.floor(i / rows) * p + p / 2, y: head + (i % rows) * p + p / 2, ...sized(x.look(id), p) }));
      x0 += width[k]! + gap;
    });
    return { height: head + rows * p + 4, dots, marks };
  };
}

/** Every vacancy of the person in one strip, the readiest to answer first. */
export function MyField({ rows }: { rows: Row[] }) {
  const t = useT();
  const router = useRouter(), [on, setOn] = useState<string | null>(null);
  const line = useMemo(() => [...rows].sort((a, b) => b.level - a.level || TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier)), [rows]);
  const draw = useCallback((w: number): Picture => {
    const p = Math.max(30, Math.min(40, w / Math.max(1, line.length))), cols = Math.floor(w / p), q = p * 1.12;
    return { height: Math.ceil(line.length / cols) * q + 4, dots: line.map((r, i) => ({ id: r.id, x: (i % cols) * p + p / 2, y: Math.floor(i / cols) * q + q / 2 + 2, ...sized(lit(r.level), p) })) };
  }, [line]);
  const cur = rows.find((r) => r.id === on), hover = useCallback((id: string | null) => setOn(id), []);
  const n = (l: ReplyLevel) => rows.filter((r) => r.level === l).length;
  return (
    <div className="strip house">
      <Dots draw={draw} scatter={60} minHeight={24} active={on} onHover={hover} onPick={(id) => router.push(jobHref(id))} label={([3, 2, 1, 0] as ReplyLevel[]).filter(n).map((l) => `${t(LIGHT_NAME[l])}: ${n(l)}`).join(". ")} />
      <p className="small">{cur ? <><b>{cur.title}</b>, {cur.company}. {cur.line}</> : <>{rich(t, "Every window is a job. {n}", { n: n(3) > 0 ? <>{t("{n} of them are lit, with people inside: knock there first.", { n: n(3) })}</> : t("None of them is lit brightly right now.") })}</>}</p>
    </div>
  );
}

export interface MarketData { /** Vacancies for other jobs altogether: a number is enough, their dots would drown the rest. */ other: number; /** The right title, but in countries where the person may not work. */ abroad: number; groups: { key: string; name: string; ids: string[] }[]; /** How readily they answer, for the vacancies that fit or could. */ level: Record<string, ReplyLevel>; ifs: { label: string; ids: string[] }[] }

/** The whole market sorted by what stands between it and the person; the buttons move dots over. */
export function Market({ d, title }: { d: MarketData; title: string }) {
  const t = useT();
  const [on, setOn] = useState<string[]>([]);
  const extra = useMemo(() => new Set(d.ifs.filter((x) => on.includes(x.label)).flatMap((x) => x.ids)), [d, on]);
  const fit = d.groups[0]!, n = fit.ids.length + extra.size;
  const draw = useMemo(() => {
    const inside = [...fit.ids, ...extra].sort((a, b) => (d.level[b] ?? 0) - (d.level[a] ?? 0)), groups = [
      { key: "fit", ids: inside, name: t("fit, at least partly"), look: (id: string) => lit(d.level[id] ?? 0) },
      ...d.groups.slice(1).map((g) => ({ key: g.key, ids: g.ids.filter((id) => !extra.has(id)), name: g.name, look: () => ({ light: 1 as const, r: 0.3 }) })),
    ];
    return blocks(groups, 28, 104, 5, 12);
  }, [d, extra, fit.ids]);
  return (
    <section className="scene">
      <h1>{title}</h1>
      <p className="mine-sub">{t("Lit windows are worth a knock, dark ones rarely are, and blinds mean there is no data yet. The rest are sorted by what stands in the way. {ifs}", { ifs: d.ifs.length > 0 && t("Switch a change on and see how many light up.") })}</p>
      {d.ifs.length > 0 && <div className="ifs" role="group" aria-label={t("What if you change")}>{d.ifs.map((x) => <button key={x.label} aria-pressed={on.includes(x.label)} onClick={() => setOn(on.includes(x.label) ? on.filter((y) => y !== x.label) : [...on, x.label])}>{x.label}: +{x.ids.length}</button>)}</div>}
      <p aria-live="polite" className="vh">{t("{n, plural, one{# job fits} other{# jobs fit}}", { n })}</p>
      <div style={{ marginTop: 20 }}><Dots draw={draw} scatter={240} minHeight={280} label={d.groups.map((g) => `${g.name}: ${g.ids.length}`).join(". ")} /></div>
      {d.abroad > 0 && <p className="small" style={{ margin: "14px 0 0" }}>{t("{n, plural, one{# more job is} other{# more jobs are}} open only to people who may work in other countries.", { n: d.abroad })}</p>}
      {d.other > 0 && <p className="small" style={{ margin: "14px 0 0" }}>{t("Another {UA} {other, plural, one{job is} other{jobs are}} for quite different roles, they are not here.", { UA: new Intl.NumberFormat(t.tag).format(d.other), other: d.other })}</p>}
    </section>
  );
}
