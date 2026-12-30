"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { GOOD_FIT, REPLY_TEXT, type ReplyLevel, TIER_ORDER, TIER_TEXT, type Tier } from "@air/core/src/verdict";
import { plural } from "@air/core/src/text";
import { jobHref } from "@/lib/href";
import type { Row } from "@/lib/rows";
import { type Dot, Dots, type Mark, type Picture } from "./dots";
import { ReplyMark } from "./reply";

const INK = "rgba(29,21,34,.66)", PALE = "rgba(29,21,34,.2)";
const TONE: Record<Tier, Partial<Dot>> = { start: { fill: "#00754f" }, good: { fill: INK }, maybe: { stroke: "rgba(29,21,34,.45)" } };

/** Blocks of dots side by side, each with its number; on a narrow screen they go one under another. */
export function blocks(groups: { key: string; ids: string[]; name: string; tone: Partial<Dot>; n?: number }[], pitch: number, minW = 118, low = 5, high = 16) {
  return (w: number): Picture => {
    const g = groups.filter((x) => x.ids.length), dots: Dot[] = [], marks: Mark[] = [], total = g.reduce((a, x) => a + x.ids.length, 0);
    if (w < 620) {
      let y = 0; const p = Math.min(pitch, Math.max(9, Math.sqrt((w * 260) / Math.max(1, total)))), cols = Math.floor(w / p);
      for (const x of g) {
        marks.push({ key: x.key, x: 0, y, w, node: <><b>{x.n ?? x.ids.length}</b><span>{x.name}</span></> }); y += x.name.length * 7.4 > w ? 76 : 56;
        x.ids.forEach((id, i) => dots.push({ id, x: (i % cols) * p + p / 2, y: y + Math.floor(i / cols) * p + p / 2, r: p * 0.36, ...x.tone }));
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
      x.ids.forEach((id, i) => dots.push({ id, x: x0 + Math.floor(i / rows) * p + p / 2, y: head + (i % rows) * p + p / 2, r: p * 0.36, ...x.tone }));
      x0 += width[k]! + gap;
    });
    return { height: head + rows * p + 4, dots, marks };
  };
}

export function Peek({ r }: { r?: Pick<Row, "id" | "title" | "company" | "line" | "level" | "pay"> }) {
  return r ? <Link className="peek" href={jobHref(r.id)}><ReplyMark level={r.level} label={false} /><b>{r.title}</b><span>{r.company}{r.pay && `, ${r.pay}`}</span><span className="small">{r.line}</span></Link> : <div className="peek" />;
}

/** The person's own vacancies as the first thing they see. */
export function MyField({ rows }: { rows: Row[] }) {
  const router = useRouter(), [on, setOn] = useState<string | null>(null);
  const draw = useMemo(() => blocks(TIER_ORDER.map((t) => ({ key: t, ids: rows.filter((r) => r.tier === t).map((r) => r.id), name: `${TIER_TEXT[t].title.toLowerCase()}, ${TIER_TEXT[t].hint}`, tone: TONE[t] })), Math.min(40, Math.max(20, 1500 / Math.sqrt(Math.max(1, rows.length) * 28))), 200, 4), [rows]);
  const cur = rows.find((r) => r.id === on) ?? rows[0], hover = useCallback((id: string | null) => { if (id) setOn(id); }, []);
  return (
    <>
      <Dots draw={draw} scatter={160} minHeight={200} active={cur?.id} onHover={hover} onPick={(id) => router.push(jobHref(id))}
        label={TIER_ORDER.map((t) => `${TIER_TEXT[t].title}: ${rows.filter((r) => r.tier === t).length}`).join(". ")} />
      <Peek r={cur} />
    </>
  );
}

export interface MarketData { total: number; groups: { key: string; name: string; ids: string[] }[]; ifs: { label: string; ids: string[] }[] }

/** The whole market sorted by what stands between it and the person; the buttons move dots over. */
export function Market({ d, title }: { d: MarketData; title: string }) {
  const [on, setOn] = useState<string[]>([]);
  const extra = useMemo(() => new Set(d.ifs.filter((x) => on.includes(x.label)).flatMap((x) => x.ids)), [d, on]);
  const fit = d.groups[0]!, n = fit.ids.length + extra.size;
  const draw = useMemo(() => {
    const inside = [...fit.ids, ...extra], groups = [
      { key: "fit", ids: inside, name: "підходять", tone: { fill: "#00754f" } },
      ...d.groups.slice(1).map((g) => ({ key: g.key, ids: g.ids.filter((id) => !extra.has(id)), name: g.name, tone: g.key === "role" ? { fill: PALE } : { fill: INK } })),
    ];
    return blocks(groups, 15, 112, 8, 24);
  }, [d, extra, fit.ids]);
  return (
    <section className="scene">
      <h1>{title}</h1>
      <p style={{ margin: "14px 0 0", fontSize: 18, maxWidth: "56ch" }}>Решту відкритих вакансій розкладено за тим, що їм заважає. {d.ifs.length > 0 && "Увімкни зміну і подивись, скільки відкриється."}</p>
      {d.ifs.length > 0 && <div className="ifs" role="group" aria-label="Що буде, якщо змінити">{d.ifs.map((x) => <button key={x.label} aria-pressed={on.includes(x.label)} onClick={() => setOn(on.includes(x.label) ? on.filter((y) => y !== x.label) : [...on, x.label])}>{x.label}: +{x.ids.length}</button>)}</div>}
      <p aria-live="polite" className="vh">Підходять {n} {plural(n, "вакансія", "вакансії", "вакансій")}</p>
      <div style={{ marginTop: 20 }}><Dots draw={draw} scatter={240} minHeight={280} label={d.groups.map((g) => `${g.name}: ${g.ids.length}`).join(". ")} /></div>
    </section>
  );
}

/** Fit against how readily they answer: the top right corner is where to spend the evening. */
export function Chances({ rows }: { rows: Row[] }) {
  const router = useRouter(), [on, setOn] = useState<string | null>(null);
  const draw = useCallback((w: number): Picture => {
    const left = w < 620 ? 0 : 172, band = 66, dots: Dot[] = [], marks: Mark[] = [], lv: ReplyLevel[] = [3, 2, 1, 0], lo = Math.min(30, ...rows.map((r) => r.score)), hi = Math.max(80, ...rows.map((r) => r.score)), sx = (v: number) => left + 12 + ((v - lo) / (hi - lo)) * (w - left - 28);
    let y = 6;
    for (const l of lv) {
      const mine = rows.filter((r) => r.level === l).sort((a, b) => a.score - b.score), put: { x: number; y: number }[] = [];
      if (!mine.length) continue;
      marks.push({ key: `l${l}`, x: 0, y: y + (w < 620 ? 0 : band / 2 - 20), w: w < 620 ? w : 156, node: <><b style={{ fontWeight: 600 }}>{REPLY_TEXT[l]}</b>{w >= 620 && <br />}{w < 620 ? ", " : ""}{mine.length}</> });
      const top = y + (w < 620 ? 24 : 0), mid = top + band / 2;
      let deep = band / 2;
      for (const r of mine) {
        const x = sx(r.score); let k = 0, dy = 0;
        while (put.some((q) => (q.x - x) ** 2 + (q.y - dy) ** 2 < 150)) { k++; dy = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 6.5; }
        put.push({ x, y: dy }); deep = Math.max(deep, Math.abs(dy) + 8);
        dots.push({ id: r.id, x, y: mid + dy + (deep - band / 2) * 0, r: 5.6, ...(l === 3 && r.score >= GOOD_FIT ? { fill: "#00754f" } : l === 0 ? { stroke: "rgba(29,21,34,.4)" } : { fill: r.score >= GOOD_FIT ? INK : PALE }) });
      }
      // A crowded band grows downwards so that it does not run into the next one.
      const push = deep - band / 2;
      if (push > 0) for (const d of dots.slice(-mine.length)) d.y += push;
      y = top + band + push * 2 + 8;
    }
    marks.push({ key: "x0", x: left, y: y + 2, node: <span className="muted nowrap">Збіг менший</span> }, { key: "x1", x: w, y: y + 2, align: "end", node: <span className="muted nowrap">Збіг найкращий</span> });
    return { height: y + 28, dots, marks };
  }, [rows]);
  const cur = rows.find((r) => r.id === on) ?? rows[0], hover = useCallback((id: string | null) => { if (id) setOn(id); }, []);
  return <div className="map"><Dots draw={draw} minHeight={360} active={cur?.id} onHover={hover} onPick={(id) => router.push(jobHref(id))} label={`Вакансії за збігом і тим, як відповідають. ${([3, 2, 1, 0] as ReplyLevel[]).map((l) => `${REPLY_TEXT[l]}: ${rows.filter((r) => r.level === l).length}`).join(". ")}`} /><Peek r={cur} /></div>;
}
