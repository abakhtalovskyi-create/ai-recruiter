"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { lightText } from "@air/core/src/verdict";
import type { Count, Market, Spot } from "@/lib/market";
import { Bus, Cat, Walker } from "./scene";
import { type Pane, type Street as Plan, BOARD, buildStreet, paintSky, paintTown } from "./street-art";
import type { W } from "@/lib/t";
import { useT } from "@/components/i18n";

const TILE = 720, FRONT = 116;
/** The sign of a house, in the letters it is painted with. */
const SIGN = "21px 'Dela Gothic One', 'Fixel Display', sans-serif", COUNT = "600 15px 'Fixel Text', sans-serif";
/** The field the reader looks for work in. */
export const FIELD = "air_field";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** What the light means behind this very window. */
const why = (t: W, s: Spot) => s.by === "fresh" && s.d != null ? (s.d === 0 ? t("opened today") : s.d === 1 ? t("opened yesterday") : t("opened {n, plural, one{# day} other{# days}} ago", { n: s.d }))
  : s.l === 3 && s.p != null ? (s.p === 0 ? t("they answered today") : s.p === 1 ? t("they answered yesterday") : t("they answered {n, plural, one{# day} other{# days}} ago", { n: s.p })) : lightText(t, s.l, s.by).toLowerCase();

export function Street({ spots, fields, total, place, places, names, field, winter, children }: Market & { fields: Count[]; names: string[]; /** The reader's own field, if they said it or their profile does. */ field: number; winter: boolean; children: React.ReactNode }) {
  const t = useT(), router = useRouter(), [moving, move] = useTransition();
  const walk = useRef<HTMLDivElement>(null), road = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null), tiles = useRef<HTMLDivElement>(null), sky = useRef<HTMLCanvasElement>(null), town = useRef<HTMLCanvasElement>(null), flakes = useRef<HTMLCanvasElement>(null), signs = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState<Plan | null>(null), [open, setOpen] = useState<string | null>(null), [here, setHere] = useState(-1), [walking, setWalking] = useState(false), [still, setStill] = useState(false);
  const [chosen, choose] = useState(field), mine = plan?.houses.some((h) => h.g === chosen) ? chosen : -1, own = useRef(field), lamps = useRef<(() => void) | null>(null);
  const byId = useMemo(() => new Map(spots.map((s) => [s.id, s])), [spots]), touched = useRef(false), first = useRef(true), /** The sign that was pressed: its house may stand on the same screen. */ aim = useRef<number | null>(null);
  const n = (x: number) => new Intl.NumberFormat(t.tag).format(x);
  // Another country is another street: it starts from the beginning, and the evening comes again.
  const go2 = (p: string) => { document.cookie = `air_street=${p};path=/;max-age=31536000;samesite=lax`; move(() => router.refresh()); };
  const was = useRef(place);

  // The street is as tall as the first screen, so it is planned once the page knows its size.
  useEffect(() => {
    const el = road.current!; let last = "";
    setOpen(null); if (was.current !== place) { was.current = place; aim.current = null; first.current = true; walk.current!.scrollLeft = 0; }
    const measure = () => {
      const W = walk.current!.clientWidth, H = el.offsetHeight, narrow = W < 900, key = `${narrow ? W : W > 0}x${H}`;
      if (key === last) return; last = key;
      const c = document.createElement("canvas").getContext("2d")!, long = (font: string, s: string) => { c.font = font; return c.measureText(s).width; };
      const boards = names.map((name, g) => Math.ceil(Math.max(long(SIGN, name), long(COUNT, t("{lit} of {all} lit", { lit: n(fields[g]!.lit), all: n(fields[g]!.all) }))) + 32));
      setPlan(buildStreet(spots.map(({ id, l, g }) => ({ id, l, g })), { height: H, front: FRONT, clear: narrow ? words.current!.offsetHeight : 0, words: narrow ? undefined : { w: words.current!.offsetWidth, h: words.current!.offsetHeight }, left: Math.round(Math.min(48, Math.max(18, W * 0.04))), winter, signs: [t("COFFEE"), t("BAKERY"), t("FLOWERS"), t("SHOE REPAIR"), t("BOOKS"), t("TEA"), t("RECORDS")], boards, mine: own.current }));
    };
    void Promise.allSettled([document.fonts.load("600 12px 'Fixel Text'", t("COFFEE")), document.fonts.load("21px 'Dela Gothic One'", names.join(""))]).then(measure);
    const ro = new ResizeObserver(measure); ro.observe(el); ro.observe(walk.current!);
    return () => ro.disconnect();
    // The names and the counts change together with the jobs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, place, winter, t]);

  // Drawn in pieces as they come near: a phone would not hold one canvas of this width.
  useEffect(() => {
    if (!plan) return;
    const box = tiles.current!, dpr = Math.min(2, devicePixelRatio || 1), W = walk.current!.clientWidth, timers: number[] = [];
    box.replaceChildren();
    const sheets = new Set<HTMLCanvasElement>();
    const draw = (cv: HTMLCanvasElement) => {
      const at = Number(cv.dataset.x), w = Number(cv.dataset.w); sheets.add(cv);
      const sheet = (lights: boolean) => { const k = document.createElement("canvas"); k.width = w * dpr; k.height = plan.height * dpr; const c = k.getContext("2d")!; c.scale(dpr, dpr); c.translate(-at, 0); plan.paint(c, at, at + w, lights, plan.houses.some((h) => h.g === own.current) ? own.current : -1); return k; };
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
    // Another field was chosen: the same street, other houses in the light.
    lamps.current = () => { first.current = false; timers.splice(0).forEach(clearTimeout); sheets.forEach(draw); };
    const paint = (cv: HTMLCanvasElement, w: number, f: (c: CanvasRenderingContext2D) => void) => { cv.width = w * dpr; cv.height = plan.height * dpr; cv.style.width = `${w}px`; cv.style.height = `${plan.height}px`; const c = cv.getContext("2d")!; c.scale(dpr, dpr); f(c); };
    paint(sky.current!, W, (c) => paintSky(c, W, plan.height, plan.ground)); paint(town.current!, Math.round(W * 1.35), (c) => paintTown(c, W * 1.35, plan.ground));
    return () => { io.disconnect(); timers.forEach(clearTimeout); lamps.current = null; };
  }, [plan]);

  // Steps, the far town that moves slower, and which house we are at.
  useEffect(() => {
    const el = walk.current!; if (!plan) return; let stop = 0, frame = 0, seen = el.scrollLeft;
    const on = () => {
      cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
        const s = el.scrollLeft, max = Math.max(1, el.scrollWidth - el.clientWidth), mid = s + el.clientWidth * 0.5;
        town.current!.style.transform = `translate3d(${-(s / max) * el.clientWidth * 0.35}px,0,0)`;
        if (el.clientWidth < 900 && Math.abs(s - seen) > 60) { seen = s; setOpen(null); }
        setHere(aim.current ?? (s < 40 ? -1 : plan.houses.find((h) => mid < h.x + h.w + 40)?.g ?? -1));
      });
      setWalking(true); clearTimeout(stop); stop = window.setTimeout(() => setWalking(false), 160);
    };
    const own = () => { aim.current = null; };
    el.addEventListener("scroll", on, { passive: true }); for (const k of ["wheel", "pointerdown", "keydown"]) el.addEventListener(k, own, { passive: true });
    return () => { el.removeEventListener("scroll", on); for (const k of ["wheel", "pointerdown", "keydown"]) el.removeEventListener(k, own); clearTimeout(stop); cancelAnimationFrame(frame); };
  }, [plan]);

  // The sign of the house we stand at stays in sight.
  useEffect(() => { const box = signs.current, b = box?.querySelector<HTMLElement>(".here") ?? box?.querySelector<HTMLElement>("[aria-pressed=true]"); if (box && b) box.scrollTo({ left: b.offsetLeft - box.offsetLeft - 40, behavior: calm() ? "auto" : "smooth" }); }, [here]);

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
  const pick = useCallback((g = -1, seen = false) => {
    if (!plan) return null;
    const el = walk.current!, s = el.scrollLeft, W = el.clientWidth, narrow = W < 900, t = words.current!;
    const clear = (p: Pane) => narrow ? p.x > s + 40 && p.x < s + W - 60 && p.y > t.offsetHeight + 8 && p.y < plan.ground - 150 : p.x > s + 150 && p.x < s + W - 150 && p.y - 150 > (p.x - 140 < t.offsetLeft + t.offsetWidth ? t.offsetHeight : 90) && p.y < plan.ground - 150;
    const good = plan.panes.filter((p) => { const v = byId.get(p.id)!; return p.l === 3 && v.t.length < 40 && (v.p ?? 99) <= 7 && clear(p); });
    const h = plan.houses.find((o) => o.g === g), in_ = (p: Pane) => !!h && p.x >= h.x && p.x < h.x + h.w, own = good.filter(in_), lit = plan.panes.filter((p) => in_(p) && p.l === 3), list = own.length || (seen && h) ? own : lit.length ? lit : good;
    return list[Math.floor(Math.random() * list.length)]?.id ?? null;
  }, [plan, byId]);
  useEffect(() => {
    if (!plan) return; let n = 0, id = 0, step = 0;
    const el = walk.current!, next = () => { if (touched.current || n++ > 5) return; setOpen(pick(own.current, true)); if (!calm()) id = window.setTimeout(next, 5200); };
    // On a phone the two of them walk to the big house by themselves: that is how one learns the street goes on.
    const big = plan.houses.find((h) => h.g === own.current) ?? plan.houses.reduce((a, b) => (b.n > a.n ? b : a), plan.houses[0]!), stop = () => { touched.current = true; cancelAnimationFrame(step); };
    if (el.clientWidth < 900 && !calm() && !touched.current && el.scrollLeft < 5 && big.x > 60) {
      const from = performance.now() + 1500, to = big.x - 30, ms = 6500;
      const go = (t: number) => { if (touched.current) return; const k = Math.min(1, Math.max(0, (t - from) / ms)); if (k > 0) el.scrollLeft = to * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2); if (k < 1) step = requestAnimationFrame(go); else id = window.setTimeout(next, 900); };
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
    if (g >= 0 && !h) return; setOpen(null); aim.current = g; setHere(g);
    const left = h ? Math.max(0, h.x - Math.max(24, (el.clientWidth - h.w) / 2)) : 0; el.scrollTo({ left, behavior: calm() ? "auto" : "smooth" });
    if (h) window.setTimeout(() => setOpen(pick(g)), calm() ? 50 : Math.abs(left - el.scrollLeft) < 40 ? 150 : 1100);
  };
  /** "This one is mine": its house keeps the light, the rest step back, and the browser remembers. */
  const settle = (g: number) => { own.current = g; choose(g); document.cookie = `${FIELD}=${g < 0 ? "all" : g};path=/;max-age=31536000;samesite=lax`; lamps.current?.(); go(g);
    // The list of fields stays at the edge of the screen, the house may be lower than that.
    if (g >= 0) { const r = walk.current!.getBoundingClientRect(); if (r.bottom > innerHeight + 8) scrollBy({ top: r.bottom - innerHeight, behavior: calm() ? "auto" : "smooth" }); } };
  const shown = plan ? plan.houses.filter((h) => h.g < 8 && (fields[h.g]!.all > 4 || h.g === chosen)) : [], home = plan?.houses.find((h) => h.g === mine);
  // A mouse can pull the street along, as a finger does.
  const drag = useRef<{ x: number; s: number; far: boolean } | null>(null);
  const p = open && plan ? plan.panes.find((o) => o.id === open) : undefined, s = open ? byId.get(open) : undefined;
  const above = p && walk.current!.clientWidth >= 900 ? p.y - 168 > (p.x < (words.current?.offsetWidth ?? 0) + 150 ? words.current!.offsetHeight : 0) : !p;
    // The note keeps inside the screen, and the two of them step aside when they would stand in front of it.
  const from = walk.current?.scrollLeft ?? 0, wide = walk.current?.clientWidth ?? 0, narrow = wide > 0 && wide < 900, mid = p ? p.x + p.w / 2 : 0;
  // Where a note under the window would cover the sign, it lies on the pavement instead, and the two of them make room.
  const docked = !!p && !!plan && !above && (narrow || p.y + p.h + 164 > plan.ground - 52 - BOARD);
  const at = narrow && p ? (mid - from > wide / 2 ? from + wide - 137 : from + 137) : wide ? Math.min(from + wide - 12 - 125, Math.max(from + 12 + 125, mid)) : mid, near = narrow || (p && !above && mid - from > wide * 0.43 - 135 && mid - from < wide * 0.43 + 290), aside = p && near ? (mid - from > wide / 2 ? "to-left" : "to-right") : "";

  return (
    <section className={`night ${still ? "still" : ""} ${walking ? "walking" : ""} ${aside}`}>
      <canvas ref={sky} className="sky" aria-hidden="true" /><i className="moon" aria-hidden="true" /><canvas ref={town} className="town" aria-hidden="true" />
      <div className="walk" ref={walk} tabIndex={0} role="group" aria-label={t("A street of jobs: {spots} windows, {active} lit. It scrolls sideways", { spots: total.all, active: total.lit })}
        onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button === 0 && !(e.target as HTMLElement).closest("a,button,.bubble,h1,p")) drag.current = { x: e.clientX, s: walk.current!.scrollLeft, far: false }; }}
        onPointerMove={(e) => { const d = drag.current; if (d) { if (Math.abs(e.clientX - d.x) > 5) d.far = true; if (d.far) walk.current!.scrollLeft = d.s - (e.clientX - d.x); return; } if (e.pointerType === "mouse") walk.current!.style.cursor = find(e) ? "pointer" : ""; }}
        onPointerUp={() => setTimeout(() => { drag.current = null; })} onPointerLeave={() => { drag.current = null; }}
        onClick={(e) => { if (drag.current?.far) return; const f = find(e); touched.current = true; if (!(e.target as HTMLElement).closest(".bubble")) setOpen(f?.id ?? null); }}>
        <div className="road" ref={road} style={plan ? { width: plan.width } : undefined}>
          {home && plan && <i className="aura" style={{ left: home.x - 150, width: home.w + 300, top: home.top - 190, height: plan.ground - home.top + 190 }} aria-hidden="true" />}
          <div className="tiles" ref={tiles} aria-hidden="true" />
          {plan && <div className="bus-line" style={{ top: plan.ground - 30, "--far": `${plan.width}px` } as React.CSSProperties} aria-hidden="true"><div><Bus /><b>{t("22 · Test task — Interview — Offer")}</b></div></div>}
          {plan?.houses.map((h) => <div key={h.g} className={`board-line ${mine < 0 ? "" : mine === h.g ? "mine" : "other"}`} style={{ left: h.x, width: h.w, top: plan.ground - 52 - BOARD }} aria-hidden="true">
            <button type="button" tabIndex={-1} onClick={() => settle(h.g)}><b>{names[h.g]}</b><small>{t("{lit} of {all} lit", { lit: n(fields[h.g]!.lit), all: n(fields[h.g]!.all) })}</small></button></div>)}
          <div className="words" ref={words}>{children}</div>
          {p && s && <>
            <i className="knock" style={{ left: p.x - 5, top: p.y - 5, width: p.w + 10, height: p.h + 10 }} aria-hidden="true" />
            <div key={s.id} className={`bubble ${docked ? "docked" : above ? "" : "under"} l${s.l}`} style={{ left: at, top: docked ? plan!.ground + 56 : above ? p.y - 14 : p.y + p.h + 14, "--tip": `${mid - at}px` } as React.CSSProperties}>
              <span>{s.l === 3 ? t("Lit") : s.l === 2 ? t("Curtains") : s.l === 1 ? t("Dark") : t("Blinds")}: {why(t, s)}</span>
              <b>{s.t}</b><small>{[s.c, s.s].filter(Boolean).join(" · ")}</small>
              <a href={s.u} target="_blank" rel="noopener noreferrer">{t("See it at the source")}</a>
            </div></>}
        </div>
      </div>
      <canvas ref={flakes} className="flakes" aria-hidden="true" />
      <div className="us" aria-hidden="true"><Walker winter={winter} /><Cat size={46} /></div>
      <div className="signs">
        <label className="from" aria-busy={moving}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 1a5 5 0 0 0-5 5c0 3.600 5 9 5 9s5-5.400 5-9a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" fill="currentColor" /></svg><span>{t("I can work in")}</span><select key={place} defaultValue={place} onChange={(e) => go2(e.target.value)}><option value="world">{t("any country")}</option>{places.map(([c, name]) => <option key={c} value={c}>{name}</option>)}</select></label>
        <label className={`from field ${mine < 0 ? "" : "set"}`}><span>{t("My field")}</span><select value={mine} onChange={(e) => settle(Number(e.target.value))}><option value={-1}>{t("My field?")}</option>{shown.map((h) => <option key={h.g} value={h.g}>{names[h.g]}</option>)}</select></label>
        <span className="whose" aria-hidden="true">{t("My field")}:</span>
        <div className="fields" ref={signs} role="group" aria-label={t("Choose your field")}>
          <button aria-pressed={mine < 0} onClick={() => settle(-1)}>{t("All")}</button>
          {shown.map((h) => <button key={h.g} className={here === h.g ? "here" : ""} aria-pressed={mine === h.g} onClick={() => settle(h.g)}>{names[h.g]} <small>{t("{lit} of {all}", { lit: n(fields[h.g]!.lit), all: n(fields[h.g]!.all) })}</small></button>)}
        </div>
        <button className="stop" aria-pressed={still} aria-label={t("Stop the movement in the picture")} onClick={() => { touched.current = true; setStill(!still); }}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">{still ? <path d="M4 2l10 6-10 6z" fill="currentColor" /> : <path d="M3 2h4v12H3zM9 2h4v12H9z" fill="currentColor" />}</svg></button>
      </div>
    </section>
  );
}
