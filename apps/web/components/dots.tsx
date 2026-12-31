"use client";
import { useEffect, useRef, useState } from "react";
import { type Light, hash, pane } from "./street-art";

/**
 * One picture language for the whole product: every mark is a real thing. A vacancy is a window, lit where
 * they answer; people and applications are dots. Marks travel to their new place when the question changes.
 */
export interface Dot { id: string; x: number; y: number; r: number; fill?: string; stroke?: string; /** Set for a vacancy: how much light there is in its window. */ light?: Light }
export interface Mark { key: string; x: number; y: number; w?: number; node: React.ReactNode; align?: "start" | "center" | "end" }
export interface Picture { height: number; dots: Dot[]; marks?: Mark[] }

interface Live { x: number; y: number; r: number; fx: number; fy: number; fr: number; tx: number; ty: number; tr: number; delay: number; fill?: string; stroke?: string; light?: Light; seed: number; dead?: boolean }

/** Room around the picture, so a ring on an edge dot is not cut. */
const EDGE = 14;
const ease = (t: number) => 1 - (1 - t) ** 4;
const rnd = (i: number, s: number) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

export function Dots({ draw, label, active, onHover, onPick, scatter = 0, minHeight = 200, ms = 900, className = "" }: {
  /** Must be stable between renders (useCallback): a new function means a new picture. */
  draw: (width: number) => Picture;
  /** What the picture says, for people who cannot see it. */
  label: string;
  active?: string | null;
  onHover?: (id: string | null) => void;
  onPick?: (id: string) => void;
  /** First appearance: start scattered this many pixels above the picture, then settle. */
  scatter?: number;
  minHeight?: number;
  ms?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(new Map<string, Live>()), pic = useRef<Picture | null>(null), frame = useRef(0), on = useRef<string | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]), [height, setHeight] = useState(minHeight);
  const paint = useRef(() => {});

  useEffect(() => {
    const el = box.current!, cv = canvas.current!, ctx = cv.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start = 0, first = live.current.size === 0, width = 0;
    const render = () => {
      const now = performance.now();
      ctx.clearRect(0, 0, cv.width, cv.height);
      const k = cv.width / Math.max(1, width + 2 * EDGE);
      ctx.setTransform(k, 0, 0, k, EDGE * k, (scatter + EDGE) * k);
      let moving = false;
      for (const [id, d] of live.current) {
        const t = still ? 1 : Math.min(1, Math.max(0, (now - start - d.delay) / ms)), e = ease(t);
        if (t < 1) moving = true;
        d.x = d.fx + (d.tx - d.fx) * e; d.y = d.fy + (d.ty - d.fy) * e; d.r = d.fr + (d.tr - d.fr) * e;
        if (d.dead && t === 1) { live.current.delete(id); continue; }
        if (d.r < 0.2) continue;
        if (d.light !== undefined) { const u = (d.r * (id === on.current ? 1.25 : 1)) / 7.5; ctx.save(); ctx.translate(d.x - 7.5 * u, d.y - 9.5 * u); ctx.scale(u, u); pane(ctx, { x: 0, y: 0, w: 15, h: 19, l: d.light }, d.seed, "#d9d2c4", true); ctx.restore(); continue; }
        ctx.beginPath(); ctx.arc(d.x, d.y, id === on.current ? d.r * 1.45 : d.r, 0, 7);
        if (d.fill) { ctx.fillStyle = d.fill; ctx.fill(); }
        if (d.stroke) { ctx.strokeStyle = d.stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
      }
      const a = on.current && live.current.get(on.current);
      if (a && a.light !== undefined) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.strokeRect(a.x - a.r * 1.25 - 4, a.y - a.r * 1.6 - 4, a.r * 2.5 + 8, a.r * 3.2 + 8); } else if (a) { ctx.beginPath(); ctx.arc(a.x, a.y, a.r * 1.45 + 3.5, 0, 7); ctx.strokeStyle = "#fff1d2"; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      frame.current = moving ? requestAnimationFrame(render) : 0;
    };
    paint.current = () => { if (!frame.current) frame.current = requestAnimationFrame(render); };
    const layout = () => {
      const w = el.clientWidth;
      if (!w || (w === width && pic.current)) return;
      const resized = width > 0;
      width = w;
      const p = draw(w), dpr = Math.min(2, devicePixelRatio || 1);
      pic.current = p;
      cv.width = Math.round((w + 2 * EDGE) * dpr); cv.height = Math.round((p.height + scatter + 2 * EDGE) * dpr);
      cv.style.height = `${p.height + scatter + 2 * EDGE}px`;
      const seen = new Set<string>();
      p.dots.forEach((d, i) => {
        seen.add(d.id);
        const was = live.current.get(d.id);
        const from = was ?? (first && scatter ? { x: rnd(i, 1) * w, y: rnd(i, 2) * (p.height + scatter) - scatter, r: d.r * (0.5 + rnd(i, 3) * 0.7) } : { x: d.x, y: d.y, r: 0 });
        live.current.set(d.id, {
          x: from.x, y: from.y, r: from.r, fx: resized ? d.x : from.x, fy: resized ? d.y : from.y, fr: resized ? d.r : from.r,
          tx: d.x, ty: d.y, tr: d.r, delay: resized ? 0 : (first && scatter ? 350 : 0) + (d.x / w) * 350, fill: d.fill, stroke: d.stroke, light: d.light, seed: was?.seed ?? hash(d.id),
        });
      });
      for (const [id, d] of live.current) if (!seen.has(id)) Object.assign(d, { fx: d.x, fy: d.y, fr: d.r, tx: d.x, ty: d.y, tr: 0, delay: 0, dead: true });
      first = false; start = performance.now();
      setMarks(p.marks ?? []); setHeight(p.height);
      paint.current();
    };
    pic.current = null;
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [draw, scatter, ms]);

  useEffect(() => { on.current = active ?? null; paint.current(); }, [active]);

  const find = (e: React.PointerEvent | React.MouseEvent) => {
    const b = box.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: string | null = null, near = 196;
    for (const [id, d] of live.current) { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < near && !d.dead) { near = q; best = id; } }
    return best;
  };
  return (
    <div ref={box} className={`dots ${className}`} style={{ height }} role="img" aria-label={label}
      onPointerMove={onHover && ((e) => { const id = find(e); e.currentTarget.style.cursor = id && onPick ? "pointer" : ""; if (id !== on.current) onHover(id); })}
      onPointerLeave={onHover && (() => onHover(null))}
      onClick={onPick && ((e) => { const id = find(e); if (id) onPick(id); })}>
      <canvas ref={canvas} style={{ top: -scatter - EDGE }} />
      {marks.map((m) => <div key={m.key} className={`mark ${m.align ?? "start"}`} style={{ left: m.x, top: m.y, width: m.w }}>{m.node}</div>)}
    </div>
  );
}
