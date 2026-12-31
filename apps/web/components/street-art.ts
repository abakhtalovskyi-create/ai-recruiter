/**
 * The street from the first page: every window is one open vacancy, and light in it means they answer there.
 * Plain canvas, no library. The same seed gives the same house every time.
 */
export type Light = 0 | 1 | 2 | 3;
export interface Lodger { id: string; l: Light; g: number }
export interface Pane { id: string; l: Light; x: number; y: number; w: number; h: number }
export interface House { g: number; x: number; w: number; top: number; n: number; lit: number }
export interface Street { width: number; height: number; ground: number; panes: Pane[]; houses: House[]; paint: (c: CanvasRenderingContext2D, from?: number, to?: number, lights?: boolean) => void }

export const LAMP = ["#ffd268", "#ffc04f", "#ffdf91", "#ffcb7a", "#ffb84a"];
const PX = 25, PY = 31, WW = 15, WH = 19;

export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const seeded = (seed: number) => { let a = (seed * 4294967296) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

type C = CanvasRenderingContext2D;
const box = (c: C, x: number, y: number, w: number, h: number, f: string) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const poly = (c: C, f: string, ...p: number[]) => { c.fillStyle = f; c.beginPath(); c.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); c.closePath(); c.fill(); };
const disc = (c: C, x: number, y: number, r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const line = (c: C, s: string, w: number, ...p: number[]) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); c.stroke(); };

/** Somebody or something behind a lit window. Shapes only: at this size a silhouette says more than a face. */
function life(c: C, x: number, y: number, w: number, h: number, r: number, winter: boolean) {
  const d = "#6b2f1c", k = Math.floor(r * 16), b = y + h;
  if (k < 3) { disc(c, x + w * 0.5, b - 8.2, 2.9, d); c.fillStyle = d; c.beginPath(); c.ellipse(x + w * 0.5, b + 0.5, 5, 6, 0, Math.PI, 0); c.fill(); }
  else if (k === 3) { disc(c, x + w * 0.42, b - 8.2, 2.9, d); c.fillStyle = d; c.beginPath(); c.ellipse(x + w * 0.42, b + 0.5, 4.6, 6, 0, Math.PI, 0); c.fill(); line(c, d, 1.7, x + w * 0.62, b - 3.5, x + w * 0.84, b - 7, x + w * 0.8, b - 12); }
  else if (k < 6) { const u = x + w * 0.6; c.fillStyle = d; c.beginPath(); c.ellipse(u, b - 2.6, 3.7, 3.4, 0, 0, 7); c.fill(); disc(c, u - 3, b - 6.2, 2.3, d); poly(c, d, u - 5.2, b - 7, u - 4.9, b - 10, u - 3.2, b - 8); poly(c, d, u - 2.6, b - 8, u - 1.2, b - 10, u - 0.9, b - 7); line(c, d, 1.2, u + 3, b - 2, u + 5, b - 4, u + 4.6, b - 7); }
  else if (k < 8) { const u = x + w * 0.32; box(c, u - 2.2, b - 3.4, 4.4, 3.4, "#a5442a"); line(c, "#46602c", 1.3, u, b - 3, u - 3, b - 8.5); line(c, "#46602c", 1.3, u, b - 3, u + 0.4, b - 10.5); line(c, "#46602c", 1.3, u, b - 3, u + 3.4, b - 8); }
  else if (k < 10) { line(c, d, 0.9, x + w / 2, y, x + w / 2, y + 4); poly(c, d, x + w / 2 - 3.6, y + 7, x + w / 2 - 1.4, y + 3.8, x + w / 2 + 1.4, y + 3.8, x + w / 2 + 3.6, y + 7); box(c, x + 1, b - 4, w - 2, 1.4, d); disc(c, x + w * 0.3, b - 6.6, 2.2, d); disc(c, x + w * 0.72, b - 6.2, 2, d); }
  else if (k === 10) { disc(c, x + w * 0.36, b - 8, 2.6, d); c.fillStyle = d; c.beginPath(); c.ellipse(x + w * 0.36, b + 0.5, 4.2, 5.6, 0, Math.PI, 0); c.fill(); poly(c, "#fff3cf", x + w * 0.6, b, x + w * 0.68, b - 5.5, x + w * 0.98, b - 5.5, x + w * 0.92, b); }
  else if (k === 11) { box(c, x + w * 0.18, b - 11, 3, 11, d); box(c, x + w * 0.42, b - 8.5, 2.4, 8.5, "#8d3f22"); box(c, x + w * 0.62, b - 10, 2.6, 10, d); }
  else if (k < 14 && winter) for (let i = 0; i < 5; i++) disc(c, x + 1.7 + i * 2.9, y + 3 + Math.sin(i * 1.7) * 1.4, 1.05, ["#d43c2b", "#2f7d56", "#2e63c9", "#d43c2b", "#2f7d56"][i]!);
}

export function pane(c: C, p: Omit<Pane, "id">, r: number, frame: string, winter: boolean) {
  const { x, y, w, h, l } = p;
  c.globalAlpha = l === 3 ? 1 : l === 2 ? 0.62 : 0.34; box(c, x - 1.8, y - 1.8, w + 3.6, h + 3.6, frame); c.globalAlpha = 1;
  if (l === 3) {
    box(c, x, y, w, h, LAMP[Math.floor(r * 977) % LAMP.length]!);
    life(c, x, y, w, h, (r * 37) % 1, winter);
    const q = (r * 91) % 1;
    if (q < 0.42) { const t = ["#d9623b", "#b8452f", "#e8a24a", "#7e9a63"][Math.floor(q * 9.5)]!; c.globalAlpha = 0.72; poly(c, t, x, y, x + 5, y, x + 2.6, y + h * 0.62, x + 3.4, y + h, x, y + h); poly(c, t, x + w, y, x + w - 5, y, x + w - 2.6, y + h * 0.62, x + w - 3.4, y + h, x + w, y + h); c.globalAlpha = 1; }
  } else if (l === 2) {
    box(c, x, y, w, h, ["#a86a35", "#96613a", "#b07a3f"][Math.floor(r * 77) % 3]!);
    c.globalAlpha = 0.28; for (let i = 0; i < 4; i++) box(c, x + 1 + i * 4, y, 1.8, h, "#3d1f14"); c.globalAlpha = 1;
  } else if (l === 1) {
    box(c, x, y, w, h, "#121b34");
    c.globalAlpha = 0.16; poly(c, "#9fb4e6", x, y + h * 0.7, x + w * 0.7, y, x + w, y, x, y + h); c.globalAlpha = 1;
  } else {
    box(c, x, y, w, h, "#232e4b"); for (let i = 0; i < 6; i++) box(c, x, y + 1.4 + i * 3.1, w, 1.5, "#3d4a6b");
  }
  // A small vent pane in the corner: every window here has one.
  if (l) { c.globalAlpha = l === 3 ? 0.9 : 0.34; box(c, x + w * 0.62, y, 1.3, h, frame); box(c, x + w * 0.62, y + h * 0.3, w * 0.38, 1.3, frame); c.globalAlpha = 1; }
}

interface Look { wall: string; shade: string; frame: string; base: string; floors: number; kind: "hut" | "town" | "khru" | "panel" | "stalin" | "brick" | "glass" | "shop" }
const LOOK: Record<number, Look> = {
  0: { kind: "panel", wall: "#3a4d74", shade: "#2f4064", frame: "#c9d0de", base: "#26344f", floors: 18 },
  1: { kind: "khru", wall: "#75546a", shade: "#64465b", frame: "#d9c9c6", base: "#4a3347", floors: 5 },
  2: { kind: "hut", wall: "#d8b48a", shade: "#c19a70", frame: "#fff2dc", base: "#5b7d8c", floors: 2 },
  3: { kind: "glass", wall: "#2c6670", shade: "#22525b", frame: "#1c444d", base: "#173a42", floors: 15 },
  4: { kind: "stalin", wall: "#b58a5e", shade: "#9b734b", frame: "#ead3ae", base: "#6f5038", floors: 9 },
  5: { kind: "brick", wall: "#97452f", shade: "#803825", frame: "#ecd2bd", base: "#4f2419", floors: 10 },
  6: { kind: "shop", wall: "#4c6a55", shade: "#3f5a47", frame: "#dcdcc4", base: "#2b3f32", floors: 6 },
  7: { kind: "town", wall: "#a9634c", shade: "#8f503b", frame: "#f3dcc2", base: "#553026", floors: 4 },
  8: { kind: "khru", wall: "#5c5f78", shade: "#4d5068", frame: "#cfd0d8", base: "#373a50", floors: 5 },
};
const CARS: [number, string][] = [[560, "#3f7f86"], [1010, "#c9b24a"], [1890, "#7a2f3c"], [2480, "#5a6db0"], [3080, "#d8d4c8"], [3900, "#3d6b4c"]];
const ORDER = [2, 7, 0, 4, 1, 5, 3, 6, 8];

const snow = (c: C, x: number, y: number, w: number, t = 5) => { c.fillStyle = "#e9effb"; c.beginPath(); c.moveTo(x - 2, y + 1); const n = Math.max(2, Math.round(w / 34)); for (let i = 0; i <= n; i++) c.quadraticCurveTo(x + (w * (i - 0.5)) / n, y - t - (i % 3), x + (w * i) / n, y - t + (i % 2) * 1.6); c.lineTo(x + w + 2, y + 1); for (let i = n; i > 0; i--) c.quadraticCurveTo(x + (w * (i - 0.5)) / n, y + 4 + (i % 3) * 1.6, x + (w * (i - 1)) / n, y + 1); c.fill(); };
const antenna = (c: C, x: number, y: number, h: number) => { line(c, "#0c1226", 1.6, x, y, x, y - h); for (let i = 0; i < 4; i++) line(c, "#0c1226", 1.3, x - 9 + i * 1.6, y - h + 3 + i * 5, x + 9 - i * 1.6, y - h + 3 + i * 5); };
const dish = (c: C, x: number, y: number) => { c.fillStyle = "#cfd6e4"; c.beginPath(); c.ellipse(x, y, 5, 6, -0.5, 0, 7); c.fill(); line(c, "#7d879c", 1, x, y, x + 5, y - 3); };

/** The stall that is open when everything else is not. */
function kiosk(c: C, x: number, y: number, winter: boolean) {
  const z = c.createRadialGradient(x + 30, y - 26, 6, x + 30, y - 26, 70); z.addColorStop(0, "rgba(255,206,110,.45)"); z.addColorStop(1, "rgba(255,206,110,0)"); c.fillStyle = z; c.fillRect(x - 45, y - 100, 150, 110);
  box(c, x, y - 48, 60, 48, "#c4432d"); box(c, x + 5, y - 40, 50, 22, "#ffd982"); disc(c, x + 20, y - 27, 4.4, "#6b2f1c"); c.beginPath(); c.ellipse(x + 20, y - 16, 8, 8, 0, Math.PI, 0); c.fill(); box(c, x + 36, y - 30, 3, 12, "#8a4a26"); box(c, x + 42, y - 27, 3, 9, "#8a4a26"); box(c, x - 2, y - 18, 64, 4, "#f3dcc2");
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#fff1d8" : "#c4432d"; c.beginPath(); c.moveTo(x - 4 + i * 8.5, y - 50); c.lineTo(x + 4.5 + i * 8.5, y - 50); c.lineTo(x + 4.5 + i * 8.5, y - 41); c.arc(x + 0.25 + i * 8.5, y - 41, 4.25, 0, Math.PI); c.fill(); }
  box(c, x + 3, y - 66, 54, 15, "#22131a"); c.fillStyle = "#ffd268"; c.font = "800 11px 'Fixel Text', sans-serif"; c.textBaseline = "middle"; c.textAlign = "center"; c.fillText("КАВА", x + 30, y - 58); c.textAlign = "left"; if (winter) snow(c, x + 1, y - 66, 58, 5);
}
/** A small car of the kind that has seen every yard in the country. */
function car(c: C, x: number, y: number, col: string, winter: boolean) {
  c.fillStyle = "rgba(4,7,18,.5)"; c.beginPath(); c.ellipse(x + 46, y, 50, 4, 0, 0, 7); c.fill();
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y - 6); c.quadraticCurveTo(x, y - 17, x + 10, y - 18); c.lineTo(x + 22, y - 20); c.quadraticCurveTo(x + 30, y - 32, x + 40, y - 32); c.lineTo(x + 58, y - 32); c.quadraticCurveTo(x + 66, y - 31, x + 72, y - 20); c.lineTo(x + 86, y - 18); c.quadraticCurveTo(x + 93, y - 16, x + 92, y - 6); c.fill();
  poly(c, "#16213f", x + 27, y - 20, x + 34, y - 28.5, x + 46, y - 28.5, x + 46, y - 20); poly(c, "#16213f", x + 49, y - 20, x + 49, y - 28.5, x + 59, y - 28.5, x + 66, y - 20);
  for (const u of [19, 73]) { disc(c, x + u, y - 5, 7.4, "#080d1c"); disc(c, x + u, y - 5, 3.4, "#9aa6bf"); } box(c, x + 1, y - 14, 4, 4, "#ff7a5c"); box(c, x + 88, y - 14, 4, 4, "#ffe9b0"); if (winter) { snow(c, x + 36, y - 32, 26, 4); snow(c, x + 74, y - 19, 14, 2.5); }
}

function door(c: C, x: number, y: number, frame: string, col: string) {
  box(c, x - 6, y - 40, 38, 5, frame); box(c, x - 3, y - 35, 32, 35, "#101830"); box(c, x, y - 32, 26, 32, col); box(c, x + 12.4, y - 32, 1.2, 32, "#0d1428"); box(c, x + 3, y - 28, 7, 10, "#ffce6e"); box(c, x + 16, y - 28, 7, 10, "#ffce6e"); disc(c, x + 9.8, y - 14, 1.3, "#f0d9a8"); disc(c, x + 13, y - 44, 3.2, "#ffe7ae");
}

export function buildStreet(people: Lodger[], o: { height: number; /** How much of the top belongs to the words. */ clear?: number; /** Pavement below the houses. */ front?: number; left?: number; winter?: boolean; only?: number[] }): Street {
  const H = o.height, ground = H - (o.front ?? 58), winter = !!o.winter, panes: Pane[] = [], houses: House[] = [], jobs: [number, number, (c: C, lights: boolean) => void][] = [], after: [number, (c: C) => void][] = [];
  const room = Math.max(4, Math.floor((ground - 54 - Math.max(96, (o.clear ?? 0) + 24)) / PY));
  let x = o.left ?? 46;
  for (const g of ORDER) {
    const all = people.filter((p) => p.g === g).sort((a, b) => hash(a.id) - hash(b.id)), n = all.length, k = LOOK[g]!;
    if (!n || (o.only && !o.only.includes(g))) continue;
    const R = seeded(hash(`house${g}`)), lit = all.filter((p) => p.l === 3).length;
    let floors = Math.min(k.floors, room, Math.max(2, Math.ceil(Math.sqrt(n * (k.kind === "glass" ? 2 : 1))) + 1));
    if (k.kind === "khru" || k.kind === "town") floors = Math.min(k.floors, room, Math.max(2, Math.ceil(n / 4)));
    const cols = Math.max(3, Math.ceil(n / floors)), pad = k.kind === "glass" ? 9 : 14, w = cols * PX + pad * 2, plinth = k.kind === "shop" ? 52 : 48, top = ground - plinth - floors * PY - 6, X = x;
    houses.push({ g, x: X, w, top, n, lit });
    const mine: Pane[] = all.map((p, i) => ({ id: p.id, l: p.l, x: X + pad + (i % cols) * PX + (PX - WW) / 2, y: top + 9 + Math.floor(i / cols) * PY + (PY - WH) / 2 - 3, w: WW, h: WH }));
    panes.push(...mine);
    const empty = floors * cols - n;
    jobs.push([X - 30, X + w + 30, (c, lights) => {
      const late: (() => void)[] = [], sn = (x: number, y: number, w: number, t?: number) => late.push(() => snow(c, x, y, w, t));
      const r = seeded(hash(`paint${g}`)), wide = X + w;
      // Roofs first: they give each house its own face against the sky.
      if (k.kind === "hut") { poly(c, "#8a3a2a", X - 14, top + 4, X + w * 0.32, top - 58, X + w * 0.74, top - 58, wide + 14, top + 4); box(c, X + w * 0.7, top - 74, 15, 40, "#6d4233"); box(c, X + w * 0.7 - 3, top - 78, 21, 6, "#54301f"); disc(c, X + w * 0.5, top - 26, 13, k.frame);  box(c, X + w * 0.5 - 0.8, top - 36, 1.6, 20, k.frame); box(c, X + w * 0.5 - 10, top - 26.8, 20, 1.6, k.frame); late.push(() => { disc(c, X + w * 0.5, top - 26, 10, "#ffcf70"); box(c, X + w * 0.5 - 0.8, top - 36, 1.6, 20, "#8a5a3a"); box(c, X + w * 0.5 - 10, top - 26.8, 20, 1.6, "#8a5a3a"); }); if (winter) sn(X + w * 0.32, top - 57, w * 0.42, 6); }
      if (k.kind === "town") { const m = Math.max(1, Math.round(cols / 5)), q = w / m; for (let i = 0; i < m; i++) { const u = X + i * q, col = ["#a9634c", "#5b7f86", "#c49a55", "#80586f"][i % 4]!, h = [40, 26, 48, 32][i % 4]!; if (i % 2) { poly(c, "#39283a", u - 3, top + 2, u + 8, top - h, u + q - 8, top - h, u + q + 3, top + 2); if (winter) sn(u + 10, top - h, q - 20, 4); } else { poly(c, col, u, top + 2, u, top - 12, u + q * 0.22, top - 12, u + q * 0.3, top - h, u + q * 0.7, top - h, u + q * 0.78, top - 12, u + q, top - 12, u + q, top + 2); poly(c, k.frame, u + q * 0.28, top - h, u + q * 0.5, top - h - 13, u + q * 0.72, top - h); if (winter) sn(u + q * 0.3, top - h - 7, q * 0.4, 4); } } }
      if (k.kind === "stalin") { box(c, X - 7, top - 8, w + 14, 9, k.frame); box(c, X - 3, top - 18, w + 6, 11, k.shade); for (let i = 0; i < w / 17; i++) box(c, X + 3 + i * 17, top - 26, 6, 9, k.frame); const m = X + w / 2; box(c, m - 58, top - 62, 116, 56, k.wall); box(c, m - 64, top - 66, 128, 7, k.frame); box(c, m - 34, top - 104, 68, 40, k.wall); box(c, m - 39, top - 108, 78, 6, k.frame); for (const u of [-42, -15, 12]) { c.fillStyle = "#26304c"; c.beginPath(); c.arc(m + u + 15, top - 40, 10, Math.PI, 0); c.lineTo(m + u + 25, top - 14); c.lineTo(m + u + 5, top - 14); c.fill(); } late.push(() => { disc(c, m, top - 84, 13, k.frame); disc(c, m, top - 84, 11, "#fff3d6"); line(c, "#5a3a22", 1.8, m, top - 84, m, top - 92); line(c, "#5a3a22", 1.8, m, top - 84, m + 6, top - 81); }); poly(c, "#6f5038", m - 14, top - 108, m, top - 172, m + 14, top - 108); line(c, "#f1d48a", 2, m, top - 190, m, top - 168); if (winter) { sn(X - 6, top - 26, w / 2 - 60, 4); sn(m + 64, top - 26, w / 2 - 60, 4); sn(m - 38, top - 108, 26, 4); sn(m + 12, top - 108, 26, 4); } }
      box(c, X, top, w, ground - top, k.wall);
      box(c, wide - Math.min(26, w * 0.08), top, Math.min(26, w * 0.08), ground - top, k.shade);
      if (k.kind === "town") { const m = Math.max(1, Math.round(cols / 5)), q = w / m; for (let i = 0; i < m; i++) box(c, X + i * q, top, q, ground - top, ["#a9634c", "#5b7f86", "#c49a55", "#80586f"][i % 4]!); for (let i = 0; i <= floors; i += 2) box(c, X, top + 5 + i * PY, w, 2, "rgba(255,240,215,.35)"); }
      if (k.kind === "panel") { for (let i = 1; i < floors + 1; i++) box(c, X, top + 5 + i * PY, w, 1.6, k.shade); for (let i = 0; i <= cols; i += 3) box(c, X + pad + i * PX - 0.8, top, 1.6, ground - top, k.shade); for (let i = 0; i < 26; i++) { c.globalAlpha = 0.35; box(c, X + pad + Math.floor((r() * cols) / 3) * 3 * PX, top + 7 + Math.floor(r() * floors) * PY, PX * 3, PY - 2, r() < 0.5 ? "#46598a" : "#33456b"); c.globalAlpha = 1; } box(c, X - 4, top - 7, w + 8, 9, "#26344f"); const lift = X + w * 0.36; box(c, lift, top - 34, 74, 28, k.shade); box(c, lift - 3, top - 37, 80, 5, "#26344f"); box(c, X + w * 0.72, top - 26, 46, 20, k.shade); antenna(c, X + w * 0.16, top - 6, 44); antenna(c, X + w * 0.62, top - 6, 34); if (winter) { sn(X - 3, top - 7, w + 6, 5); sn(lift - 2, top - 37, 78, 5); sn(X + w * 0.72, top - 26, 46, 4); } }
      if (k.kind === "khru") { box(c, X - 5, top - 8, w + 10, 10, k.base); for (let i = 1; i < floors; i++) box(c, X, top + 5 + i * PY, w, 1.2, k.shade); for (let i = 0; i < w / 110; i++) box(c, X + 40 + i * 110, top - 24, 14, 17, "#8c4a38"); antenna(c, X + w * 0.3, top - 7, 38); if (winter) sn(X - 4, top - 8, w + 8, 5); }
      if (k.kind === "brick") { c.globalAlpha = 0.3; for (let y = top + 4; y < ground - 40; y += 6) for (let i = 0; i < w / 26; i++) if (r() < 0.5) box(c, X + i * 26 + (y % 12 ? 0 : 13), y, 12, 2, "#5f2516"); c.globalAlpha = 1; box(c, X - 5, top - 9, w + 10, 10, k.base); const t = X + w * 0.68; box(c, t + 4, top - 28, 4, 22, "#26160f"); box(c, t + 40, top - 28, 4, 22, "#26160f"); box(c, t, top - 72, 48, 46, "#5b3524"); poly(c, "#3b2015", t - 5, top - 70, t + 24, top - 92, t + 53, top - 70); if (winter) { sn(X - 4, top - 9, w * 0.66, 5); sn(t + 2, top - 80, 44, 5); } }
      if (k.kind === "glass") { poly(c, k.wall, X, top + 1, X, top - 26, wide, top - 6, wide, top + 1); for (let i = 0; i <= cols; i++) box(c, X + pad + i * PX - 1, top - 4, 1.6, ground - top, "#3f8089"); line(c, "#e6533c", 2, X + 22, top - 24, X + 22, top - 60); disc(c, X + 22, top - 62, 3, "#ff6a4d"); if (winter) sn(X, top - 17, w * 0.4, 4); }
      if (k.kind === "shop") { box(c, X - 4, top - 8, w + 8, 9, k.base); poly(c, "#6d4a3b", X + 10, top - 8, X + 26, top - 34, wide - 26, top - 34, wide - 10, top - 8); for (let u = X + 46; u < wide - 60; u += 90) late.push(() => { box(c, u, top - 30, 24, 20, "#8d8f80"); box(c, u + 3, top - 27, 18, 15, "#ffce6e"); }); if (winter) sn(X + 24, top - 34, w - 48, 5); }
      // Night falls on the walls, and only then come snow and light.
      { const z = c.createLinearGradient(0, top - 110, 0, ground); z.addColorStop(0, "rgba(16,24,58,.5)"); z.addColorStop(0.55, "rgba(20,26,62,.36)"); z.addColorStop(1, "rgba(40,24,48,.16)"); c.globalCompositeOperation = "source-atop"; c.fillStyle = z; c.fillRect(X - 16, top - 200, w + 32, ground - top + 200); c.globalCompositeOperation = "source-over"; }
      late.forEach((f) => f());
      // Ground floor.
      const base = ground - plinth + 8;
      if (k.kind === "shop") { box(c, X, base, w, plinth - 8, k.base); let u = X + 12; const signs: [string, string, string][] = [["КАВА", "#d9482f", "#ffe9c4"], ["ХЛІБ", "#e0a23a", "#3b1d0d"], ["КВІТИ", "#2f7d56", "#eafbe9"], ["РЕМОНТ ВЗУТТЯ", "#2e4fa8", "#fff"]]; for (const [t, bg, fg] of signs) { const sw = t.length * 9 + 26; if (u + sw > wide - 10) break; box(c, u, base + 14, sw, ground - base - 14, "#ffcf70"); c.globalAlpha = 0.25; box(c, u + sw * 0.62, base + 14, 2, ground - base - 14, "#4b2a12"); c.globalAlpha = 1; for (let i = 0; i < sw / 9; i++) box(c, u + i * 9, base + 13, 9, 6, i % 2 ? "#fff1d8" : bg); box(c, u, base, sw, 14, bg); c.fillStyle = fg; c.font = "800 11px 'Fixel Text', sans-serif"; c.textBaseline = "middle"; c.fillText(t, u + 10, base + 7.5); u += sw + 14; } }
      else if (k.kind === "hut") { box(c, X, ground - 14, w, 14, k.base); door(c, X + w * 0.68, ground, k.frame, "#3b7a6b"); }
      else { box(c, X, base + 16, w, plinth - 24, k.base); const m = Math.max(1, Math.round(w / 210)); for (let i = 0; i < m; i++) door(c, X + (w * (i + 0.5)) / m - 13, ground, k.frame, ["#7a3b2c", "#345e53", "#5a4632"][i % 3]!); }
      if (empty > 0 && k.kind !== "hut") for (let i = 0; i < empty; i++) { const u = X + pad + ((n + i) % cols) * PX + (PX - WW) / 2; if (i % 3 === 0) { box(c, u - 1, top + 12 + (floors - 1) * PY, 17, 11, "#8791a6"); for (let j = 0; j < 3; j++) box(c, u + 1, top + 14 + (floors - 1) * PY + j * 3, 13, 1, "#5a647a"); } }
      for (const p of mine) if (lights && p.l === 3) { const z = c.createRadialGradient(p.x + 7, p.y + 9, 2, p.x + 7, p.y + 9, 25); z.addColorStop(0, "rgba(255,196,84,.34)"); z.addColorStop(1, "rgba(255,196,84,0)"); c.fillStyle = z; c.fillRect(p.x - 18, p.y - 16, 50, 50); }
      for (const p of mine) pane(c, lights || p.l < 3 ? p : { ...p, l: 1 }, hash(p.id), k.frame, winter);
      // Balconies, all glazed by their owners' taste, and one that got out of hand.
      if (k.kind === "panel" || k.kind === "khru") for (let i = 0; i < floors; i++) for (let j = k.kind === "panel" ? 2 : 3; j < cols - 1; j += k.kind === "panel" ? 6 : 5) { if (i * cols + j + 1 >= n) continue; const u = X + pad + j * PX - 1, y = top + 9 + i * PY + 18; box(c, u, y, PX * 2 + 2, 9, ["#8996b4", "#b59a7a", "#6f8f86", "#a3727a", "#c9c2b0"][Math.floor(r() * 5)]!); c.globalAlpha = 0.25; for (let q = 0; q < 8; q++) box(c, u + 3 + q * 6.4, y, 1.4, 9, "#10182e"); c.globalAlpha = 1; if (winter && r() < 0.6) box(c, u, y - 1.6, PX * 2 + 2, 2.4, "#e9effb"); if (r() < 0.22) { line(c, "#d8dde8", 0.8, u + 4, y - 3, u + 46, y - 4); for (let q = 0; q < 4; q++) box(c, u + 7 + q * 10, y - 4, 6, 8, ["#e9e4d8", "#d9482f", "#2e63c9", "#e0a23a"][q]!); } }
      if (k.kind === "khru" && cols > 12) { const u = X + pad + 9 * PX - 6, y = top + 9 + 1 * PY + 12; box(c, u, y + 6, PX * 3 + 14, 8, "#c79a4c"); box(c, u, y + 13, PX * 3 + 14, PY - 14, "#9a7236"); for (let q = 0; q < 5; q++) box(c, u + 5 + q * 16.6, y + 17, 11, 9, q % 2 ? "#ffcf70" : "#ffe09a"); line(c, "#6d4d22", 3, u + 6, y + PY - 1, u + 18, y + PY + 14); line(c, "#6d4d22", 3, u + PX * 3 + 8, y + PY - 1, u + PX * 3 - 4, y + PY + 14); }
      for (let i = 0; i < w / 130; i++) if (k.kind !== "hut" && k.kind !== "glass") dish(c, X + pad + Math.floor(r() * cols) * PX - 1, top + 20 + Math.floor(r() * (floors - 1)) * PY);
    }]);
    const gap = [58, 84, 66, 96, 74, 90, 70, 80, 60][ORDER.indexOf(g)]!, a = X + w, kind = ORDER.indexOf(g) % 4;
    after.push([a + gap / 2, (c) => {
      const m = a + gap / 2, at = ORDER.indexOf(g);
      if (at === 1) return kiosk(c, m - 30, ground, winter);
      if (kind === 1 || kind === 3) { line(c, "#0b1226", 5, m, ground + 3, m - 1, ground - 46); const br = seeded(hash(`tree${a}`)); const grow = (u: number, v: number, an: number, len: number, d: number) => { const u2 = u + Math.cos(an) * len, v2 = v + Math.sin(an) * len; line(c, "#0b1226", d * 0.95, u, v, u2, v2); if (d > 0.8) { grow(u2, v2, an - 0.32 - br() * 0.35, len * 0.76, d - 0.95); grow(u2, v2, an + 0.3 + br() * 0.35, len * 0.74, d - 0.95); } if (winter && d > 1.2) line(c, "#dfe7f7", 1.2, u + 0.6, v - 1.6, u2 + 0.6, v2 - 1.6); }; c.lineCap = "round"; if (!winter) { const q = seeded(hash(`leaf${a}`)); for (let i = 0; i < 26; i++) disc(c, m - 36 + q() * 74, ground - 128 + q() * 62, 8 + q() * 9, ["#1f3b3a", "#26483f", "#1a3237"][i % 3]!); }
        grow(m - 1, ground - 44, -Math.PI / 2 - 0.05, 32, 4.2); c.lineCap = "butt"; }
      else { line(c, "#0b1226", 3.4, m, ground + 10, m, ground - 96); line(c, "#0b1226", 3, m, ground - 95, m + 20, ground - 101); const z = c.createRadialGradient(m + 22, ground - 96, 3, m + 22, ground - 70, 96); z.addColorStop(0, "rgba(255,214,130,.62)"); z.addColorStop(0.35, "rgba(255,205,115,.2)"); z.addColorStop(1, "rgba(255,205,115,0)"); c.fillStyle = z; c.fillRect(m - 80, ground - 170, 204, 220); poly(c, "#0b1226", m + 14, ground - 99, m + 18, ground - 105, m + 27, ground - 105, m + 31, ground - 99); c.fillStyle = "#fff0c4"; c.beginPath(); c.ellipse(m + 22.5, ground - 98, 7, 3.4, 0, 0, 7); c.fill(); }
    }]);
    x += w + gap;
  }
  const width = x + 10;
  return {
    width, height: H, ground, panes, houses,
    paint: (c, from = 0, to = width, lights = true) => {
      for (const [l, r, f] of jobs) if (r > from && l < to) f(c, lights);
      const front = H - ground;
      box(c, from, ground, to - from, front, "#1a2440"); box(c, from, ground, to - from, 5, winter ? "#dfe7f7" : "#2c3a5e"); box(c, from, ground + 24, to - from, 4, "#0f1730"); box(c, from, ground + 28, to - from, H, "#0c1328");
      if (winter) { c.fillStyle = "#c9d5ee"; c.globalAlpha = 0.55; for (let i = Math.floor(from / 46) - 1; i < to / 46 + 1; i++) { c.beginPath(); c.ellipse(i * 46 + 12, ground + 26, 30 + (((i % 4) + 4) % 4) * 7, 3.4, 0, 0, 7); c.fill(); } c.globalAlpha = 1; }
      for (const [at, f] of after) if (at > from - 160 && at < to + 160) f(c);
      for (const [u, col] of CARS) if (u > from - 110 && u < to && u < width - 120) car(c, u, ground + 23, col, winter);
      // The near side: a kerb and a pavement to walk on.
      if (front > 70) { box(c, from, ground + 52, to - from, 5, winter ? "#b9c6e2" : "#33415f"); box(c, from, ground + 57, to - from, H, "#17203c"); for (let u = Math.floor(from / 74) * 74; u < to; u += 74) line(c, "#101831", 1.5, u + 16, ground + 57, u, H); }
    },
  };
}

/** Moon, stars and the far side of town, drawn once behind the street. */
export function paintSky(c: C, w: number, h: number, ground: number) {
  const r = seeded(0.37);
  for (let i = 0; i < w / 9; i++) { const y = r() ** 1.7 * (ground - 120); c.globalAlpha = 0.25 + r() * 0.65; disc(c, r() * w, y, r() < 0.12 ? 1.5 : 0.8, "#fff3d6"); }
  c.globalAlpha = 1;
}
export function paintTown(c: C, w: number, ground: number) {
  const r = seeded(0.71); let x = -20;
  while (x < w) {
    const u = 34 + r() * 74, t = 90 + r() * 170, col = r() < 0.5 ? "#22305c" : "#283663", y = ground - t; box(c, x, y, u, t + 20, col);
    const kind = r(); if (kind < 0.16) { disc(c, x + u / 2, y + 2, u * 0.3, col); poly(c, col, x + u / 2 - u * 0.14, y - u * 0.24, x + u / 2, y - u * 0.62, x + u / 2 + u * 0.14, y - u * 0.24); line(c, "#c9a95e", 1.6, x + u / 2, y - u * 0.6, x + u / 2, y - u * 0.6 - 12); line(c, "#c9a95e", 1.4, x + u / 2 - 4, y - u * 0.6 - 7, x + u / 2 + 4, y - u * 0.6 - 7); } else if (kind < 0.4) line(c, col, 2, x + u * 0.6, y, x + u * 0.6, y - 22);
    for (let i = 0; i < t / 14; i++) for (let j = 0; j < u / 12 - 1; j++) if (r() < 0.13) { c.globalAlpha = 0.55; box(c, x + 6 + j * 12, y + 8 + i * 14, 4, 5, "#e8b765"); c.globalAlpha = 1; }
    x += u + (r() < 0.3 ? r() * 40 : -4);
  }
}
