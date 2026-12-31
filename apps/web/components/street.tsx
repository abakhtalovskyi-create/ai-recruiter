"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { REPLY_TEXT } from "@air/core/src/verdict";
import { plural } from "@air/core/src/text";
import type { Spot } from "@/lib/market";
import { Bus, Cat, Walker } from "./scene";
import { type Pane, type Street as Plan, buildStreet, paintSky, paintTown } from "./street-art";

const TILE = 720, FRONT = 116;
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0");
/** Every field has its own address on this street. */
const ADDRESS = ["вул. Розробки", "пров. Тестування", "вул. Дизайну", "вул. Аналітики", "просп. Менеджменту", "вул. Маркетингу", "вул. Продажів", "пл. HR", "вул. Решти"];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const day = (p: number | null) => (p == null ? null : p === 0 ? "відповідали сьогодні" : p === 1 ? "відповідали вчора" : `відповідали ${p} ${plural(p, "день", "дні", "днів")} тому`);

export function Street({ spots, fields, winter, children }: { spots: Spot[]; fields: readonly string[]; winter: boolean; children: React.ReactNode }) {
  const walk = useRef<HTMLDivElement>(null), road = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null), tiles = useRef<HTMLDivElement>(null), sky = useRef<HTMLCanvasElement>(null), town = useRef<HTMLCanvasElement>(null), flakes = useRef<HTMLCanvasElement>(null), signs = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState<Plan | null>(null), [open, setOpen] = useState<string | null>(null), [here, setHere] = useState(-1), [walking, setWalking] = useState(false), [still, setStill] = useState(false);
  const byId = useMemo(() => new Map(spots.map((s) => [s.id, s])), [spots]), touched = useRef(false), first = useRef(true);
  const counts = useMemo(() => fields.map((_, i) => ({ all: spots.filter((s) => s.g === i).length, lit: spots.filter((s) => s.g === i && s.l === 3).length })), [spots, fields]);

  // The street is as tall as the first screen, so it is planned once the page knows its size.
  useEffect(() => {
    const el = road.current!; let last = "";
    const measure = () => {
      const W = walk.current!.clientWidth, H = el.offsetHeight, narrow = W < 900, key = `${narrow ? W : W > 0}x${H}`;
      if (key === last) return; last = key;
      setPlan(buildStreet(spots.map(({ id, l, g }) => ({ id, l, g })), { height: H, front: FRONT, clear: narrow ? words.current!.offsetHeight : 0, left: Math.round(Math.min(48, Math.max(18, W * 0.04))), winter }));
    };
    void document.fonts.load("600 12px 'Fixel Text'", "КАВА").finally(measure);
    const ro = new ResizeObserver(measure); ro.observe(el); ro.observe(walk.current!);
    return () => ro.disconnect();
  }, [spots, winter]);

  // Drawn in pieces as they come near: a phone would not hold one canvas of this width.
  useEffect(() => {
    if (!plan) return;
    const box = tiles.current!, dpr = Math.min(2, devicePixelRatio || 1), W = walk.current!.clientWidth, timers: number[] = [];
    box.replaceChildren();
    const draw = (cv: HTMLCanvasElement) => {
      const at = Number(cv.dataset.x), w = Number(cv.dataset.w); if (cv.width > 300 && cv.dataset.done) return; cv.dataset.done = "1";
      const sheet = (lights: boolean) => { const k = document.createElement("canvas"); k.width = w * dpr; k.height = plan.height * dpr; const c = k.getContext("2d")!; c.scale(dpr, dpr); c.translate(-at, 0); plan.paint(c, at, at + w, lights); return k; };
      cv.width = w * dpr; cv.height = plan.height * dpr; const c = cv.getContext("2d")!, lit = sheet(true);
      if (!first.current || calm() || at > W) { c.drawImage(lit, 0, 0); return; }
      // The first look: evening comes, and the lights go on one by one.
      c.drawImage(sheet(false), 0, 0);
      const mine = plan.panes.filter((p) => p.l === 3 && p.x + 30 > at && p.x < at + w);
      mine.forEach((p) => timers.push(window.setTimeout(() => { const x = (p.x - 5 - at) * dpr, y = (p.y - 6) * dpr; c.drawImage(lit, x, y, 25 * dpr, 31 * dpr, x, y, 25 * dpr, 31 * dpr); }, 250 + Math.random() ** 1.4 * 2300)));
      timers.push(window.setTimeout(() => { c.clearRect(0, 0, cv.width, cv.height); c.drawImage(lit, 0, 0); }, 2700));
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { draw(e.target as HTMLCanvasElement); io.unobserve(e.target); } }), { root: walk.current, rootMargin: "0px 500px" });
    for (let x = 0; x < plan.width; x += TILE) {
      const cv = document.createElement("canvas"), w = Math.min(TILE, Math.ceil(plan.width - x)); cv.width = cv.height = 1; cv.dataset.x = String(x); cv.dataset.w = String(w); cv.style.cssText = `left:${x}px;width:${w}px;height:${plan.height}px`; box.append(cv); io.observe(cv);
    }
    timers.push(window.setTimeout(() => { first.current = false; }, 400));
    const paint = (cv: HTMLCanvasElement, w: number, f: (c: CanvasRenderingContext2D) => void) => { cv.width = w * dpr; cv.height = plan.height * dpr; cv.style.width = `${w}px`; cv.style.height = `${plan.height}px`; const c = cv.getContext("2d")!; c.scale(dpr, dpr); f(c); };
    paint(sky.current!, W, (c) => paintSky(c, W, plan.height, plan.ground)); paint(town.current!, Math.round(W * 1.35), (c) => paintTown(c, W * 1.35, plan.ground));
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, [plan]);

  // Steps, the far town that moves slower, and which house we are at.
  useEffect(() => {
    const el = walk.current!; if (!plan) return; let stop = 0, frame = 0, seen = el.scrollLeft;
    const on = () => {
      cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
        const s = el.scrollLeft, max = Math.max(1, el.scrollWidth - el.clientWidth), mid = s + el.clientWidth * 0.5;
        town.current!.style.transform = `translate3d(${-(s / max) * el.clientWidth * 0.35}px,0,0)`;
        if (el.clientWidth < 900 && Math.abs(s - seen) > 60) { seen = s; setOpen(null); }
        setHere(s < 40 ? -1 : plan.houses.find((h) => mid < h.x + h.w + 40)?.g ?? -1);
      });
      setWalking(true); clearTimeout(stop); stop = window.setTimeout(() => setWalking(false), 160);
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => { el.removeEventListener("scroll", on); clearTimeout(stop); cancelAnimationFrame(frame); };
  }, [plan]);

  // The sign of the house we stand at stays in sight.
  useEffect(() => { const box = signs.current, b = box?.querySelector<HTMLElement>("[aria-pressed=true]"); if (box && b) box.scrollTo({ left: b.offsetLeft - box.offsetLeft - 40, behavior: calm() ? "auto" : "smooth" }); }, [here]);

  // Snow, a handful of flakes, and only while somebody can see it.
  useEffect(() => {
    if (!winter || still || !plan || calm()) return;
    const cv = flakes.current!, W = walk.current!.clientWidth, H = plan.height, c = cv.getContext("2d")!; cv.width = W; cv.height = H;
    const f = Array.from({ length: Math.min(110, Math.round(W / 11)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2, v: 14 + Math.random() * 30, s: Math.random() * 6 })); let id = 0, last = 0, seen = true;
    const io = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; if (seen) { last = 0; cancelAnimationFrame(id); id = requestAnimationFrame(tick); } }); io.observe(cv);
    const tick = (t: number) => { if (last && t - last < 30) { id = requestAnimationFrame(tick); return; } const d = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t; c.clearRect(0, 0, W, H); c.fillStyle = "#fff"; const sc = walk.current?.scrollLeft ?? 0, t0 = words.current, tw = (t0?.offsetWidth ?? 0) - (W < 900 ? 0 : sc), th = t0?.offsetHeight ?? 0; for (const p of f) { p.y += p.v * d; p.x += Math.sin(t / 1400 + p.s) * 9 * d; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } /* Never across the words. */ if (p.x < tw && p.y < th) continue; c.globalAlpha = 0.35 + p.r * 0.2; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } if (seen) id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(id); io.disconnect(); c.clearRect(0, 0, W, H); };
  }, [winter, still, plan]);

  // A few windows speak up by themselves, then the street is left alone.
  const pick = useCallback(() => {
    if (!plan) return null;
    const el = walk.current!, s = el.scrollLeft, W = el.clientWidth, narrow = W < 900, t = words.current!;
    const clear = (p: Pane) => narrow ? p.x > s + 40 && p.x < s + W - 60 && p.y > t.offsetHeight + 8 && p.y < plan.ground - 110 : p.x > s + 150 && p.x < s + W - 150 && p.y - 150 > (p.x - 140 < t.offsetLeft + t.offsetWidth ? t.offsetHeight : 90) && p.y < plan.ground - 130;
    const good = plan.panes.filter((p) => { const v = byId.get(p.id)!; return p.l === 3 && v.t.length < 40 && (v.p ?? 99) <= 7 && clear(p); });
    return good[Math.floor(Math.random() * good.length)]?.id ?? null;
  }, [plan, byId]);
  useEffect(() => {
    if (!plan) return; let n = 0, id = 0, step = 0;
    const el = walk.current!, next = () => { if (touched.current || n++ > 5) return; setOpen(pick()); if (!calm()) id = window.setTimeout(next, 5200); };
    // On a phone the two of them walk to the big house by themselves: that is how one learns the street goes on.
    const big = plan.houses.reduce((a, b) => (b.n > a.n ? b : a), plan.houses[0]!), stop = () => { touched.current = true; cancelAnimationFrame(step); };
    if (el.clientWidth < 900 && !calm() && !touched.current && el.scrollLeft < 5) {
      const from = performance.now() + 1500, to = big.x - 30, ms = 6500;
      const go = (t: number) => { const k = Math.min(1, Math.max(0, (t - from) / ms)); if (k > 0) el.scrollLeft = to * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2); if (k < 1) step = requestAnimationFrame(go); else id = window.setTimeout(next, 900); };
      step = requestAnimationFrame(go);
    } else id = window.setTimeout(next, calm() ? 0 : 2400);
    el.addEventListener("pointerdown", stop, { passive: true }); el.addEventListener("focusin", stop);
    return () => { clearTimeout(id); cancelAnimationFrame(step); el.removeEventListener("pointerdown", stop); el.removeEventListener("focusin", stop); };
  }, [plan, pick]);

  const find = (e: React.PointerEvent | React.MouseEvent) => {
    if (!plan || (e.target as HTMLElement).closest("a,button,.bubble")) return null;
    const r = road.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best: Pane | null = null, d = 20; for (const p of plan.panes) { const k = Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y); if (k < d) { d = k; best = p; } } return best;
  };
  const go = (g: number) => {
    touched.current = true; const el = walk.current!, h = plan?.houses.find((o) => o.g === g);
    if (g >= 0 && !h) return; setOpen(null);
    const left = h ? Math.max(0, h.x - Math.max(24, (el.clientWidth - h.w) / 2)) : 0; el.scrollTo({ left, behavior: calm() ? "auto" : "smooth" });
    if (h) window.setTimeout(() => setOpen(pick()), calm() ? 50 : 1100);
  };
  // A mouse can pull the street along, as a finger does.
  const drag = useRef<{ x: number; s: number; far: boolean } | null>(null);
  const p = open && plan ? plan.panes.find((o) => o.id === open) : undefined, s = open ? byId.get(open) : undefined;
  const above = p && walk.current!.clientWidth >= 900 ? p.y - 168 > (p.x < (words.current?.offsetWidth ?? 0) + 150 ? words.current!.offsetHeight : 0) : !p;
  const active = spots.filter((x) => x.l === 3).length;
  // On a phone the note keeps inside the screen and the two of them step aside for it.
  const from = walk.current?.scrollLeft ?? 0, wide = walk.current?.clientWidth ?? 0, narrow = wide > 0 && wide < 900, mid = p ? p.x + p.w / 2 : 0;
  const at = narrow ? Math.min(from + wide - 12 - 125, Math.max(from + 12 + 125, mid)) : mid, aside = p && narrow ? (mid - from > wide / 2 ? "to-left" : "to-right") : "";

  return (
    <section className={`night ${still ? "still" : ""} ${walking ? "walking" : ""} ${aside}`}>
      <canvas ref={sky} className="sky" aria-hidden="true" /><i className="moon" aria-hidden="true" /><canvas ref={town} className="town" aria-hidden="true" />
      <div className="walk" ref={walk} tabIndex={0} role="group" aria-label={`Вулиця вакансій: ${spots.length} вікон, світиться ${active}. Гортається вбік`}
        onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button === 0 && !(e.target as HTMLElement).closest("a,button,.bubble,h1,p")) drag.current = { x: e.clientX, s: walk.current!.scrollLeft, far: false }; }}
        onPointerMove={(e) => { const d = drag.current; if (d) { if (Math.abs(e.clientX - d.x) > 5) d.far = true; if (d.far) walk.current!.scrollLeft = d.s - (e.clientX - d.x); return; } if (e.pointerType === "mouse") walk.current!.style.cursor = find(e) ? "pointer" : ""; }}
        onPointerUp={() => setTimeout(() => { drag.current = null; })} onPointerLeave={() => { drag.current = null; }}
        onClick={(e) => { if (drag.current?.far) return; const f = find(e); touched.current = true; if (!(e.target as HTMLElement).closest(".bubble")) setOpen(f?.id ?? null); }}>
        <div className="road" ref={road} style={plan ? { width: plan.width } : undefined}>
          <div className="tiles" ref={tiles} aria-hidden="true" />
          {plan && <div className="bus-line" style={{ top: plan.ground - 30, "--far": `${plan.width}px` } as React.CSSProperties} aria-hidden="true"><div><Bus /><b>22 · Тестове — Співбесіда — Офер</b></div></div>}
          {plan?.houses.map((h) => <span key={h.g} className="plate" style={{ left: h.x + (h.w > 300 ? 10 : 6), top: plan.ground - 34 }} aria-hidden="true">{ADDRESS[h.g]}, {h.n}</span>)}
          <div className="words" ref={words}>{children}</div>
          {p && s && <>
            <i className="knock" style={{ left: p.x - 5, top: p.y - 5, width: p.w + 10, height: p.h + 10 }} aria-hidden="true" />
            <div key={s.id} className={`bubble ${above ? "" : "under"} l${s.l}`} style={{ left: at, top: above ? p.y - 14 : p.y + p.h + 14, "--tip": `${mid - at}px` } as React.CSSProperties}>
              <span>{s.l === 3 ? "Світиться" : s.l === 2 ? "За шторою" : s.l === 1 ? "Темно" : "Жалюзі"}: {s.l === 3 && day(s.p) ? day(s.p) : REPLY_TEXT[s.l].toLowerCase()}</span>
              <b>{s.t}</b><small>{[s.c, s.s].filter(Boolean).join(" · ")}</small>
              <a href={s.u} target="_blank" rel="noopener noreferrer">Подивитися на Djinni</a>
            </div></>}
        </div>
      </div>
      <canvas ref={flakes} className="flakes" aria-hidden="true" />
      <div className="us" aria-hidden="true"><Walker winter={winter} /><Cat size={46} /></div>
      <div className="signs">
        <div className="fields" ref={signs} role="group" aria-label="Перейти до будинку за напрямом">
          <button aria-pressed={here === -1} onClick={() => go(-1)}>Початок вулиці</button>
          {plan ? plan.houses.map((h) => counts[h.g]!.all > 4 && h.g < 8 && <button key={h.g} aria-pressed={here === h.g} onClick={() => go(h.g)}>{fields[h.g]} <small>{counts[h.g]!.lit} з {num(counts[h.g]!.all)}</small></button>) : null}
        </div>
        <button className="stop" aria-pressed={still} aria-label="Зупинити рух на картинці" onClick={() => { touched.current = true; setStill(!still); }}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">{still ? <path d="M4 2l10 6-10 6z" fill="currentColor" /> : <path d="M3 2h4v12H3zM9 2h4v12H9z" fill="currentColor" />}</svg></button>
      </div>
    </section>
  );
}
