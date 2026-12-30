"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { plural } from "@air/core/src/text";
import { moveApp, moveBack, saveNotesNow } from "@/app/actions";
import { jobHref } from "@/lib/href";
import { Icon } from "./icons";
import { useToast } from "./toast";

export interface Card { id: string; jobId: string; title: string; company: string; url: string; status: string; days: number; sent: string; notes: string; due: boolean }
const NAME: Record<string, string> = { submitted: "Подано", viewed: "Переглянули", screen: "Скринінг", interview: "Інтерв’ю", final: "Фінал", offer: "Офер", rejected: "Відмова", ghosted: "Без відповіді", withdrawn: "Відкликано" };
const COLS: { name: string; to: string; has: string[] }[] = [
  { name: "Чекаємо", to: "submitted", has: ["submitted", "viewed"] }, { name: "Розмова", to: "screen", has: ["screen"] }, { name: "Інтерв’ю", to: "interview", has: ["interview", "final"] },
  { name: "Офер", to: "offer", has: ["offer"] }, { name: "Завершено", to: "rejected", has: ["rejected", "ghosted", "withdrawn"] },
];

export function Board({ cards }: { cards: Card[] }) {
  const [list, setList] = useState(cards), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null);
  const toast = useToast(), [, start] = useTransition();
  useEffect(() => setList(cards), [cards]);
  const move = (id: string, status: string) => {
    const c = list.find((x) => x.id === id), before = list;
    if (!c || c.status === status) return;
    setList(list.map((x) => (x.id === id ? { ...x, status, due: false } : x)));
    start(async () => {
      const was = await moveApp(id, status).catch(() => null);
      if (!was) { setList(before); toast("Не вдалося змінити стан. Спробуй ще раз.", { bad: true }); return; }
      toast(status === "offer" ? `Офер від ${c.company}. Вітаємо!` : `${c.company}: ${NAME[status]!.toLowerCase()}`, { undo: () => { setList(before); start(() => moveBack(id, was)); } });
    });
  };
  const cur = list.find((c) => c.id === open);
  return (
    <>
      <div className="board">
        {COLS.map((col) => {
          const mine = list.filter((c) => col.has.includes(c.status));
          return (
            <section key={col.name} className={`col ${over === col.name ? "over" : ""} ${mine.length ? "" : "empty"}`} aria-label={`${col.name}: ${mine.length}`}
              onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(col.name); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); const c = list.find((x) => x.id === drag); if (c && !col.has.includes(c.status)) move(c.id, col.to); setDrag(null); }}>
              <h2>{col.name}<span>{mine.length}</span></h2>
              {mine.map((c) => (
                <article key={c.id} className={`app-card ${drag === c.id ? "drag" : ""}`} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); setDrag(c.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
                  <h3><button onClick={() => setOpen(c.id)}>{c.title}</button></h3>
                  <p>{c.company}</p>
                  {c.status === "submitted" && <div className="days" title={`${c.days} ${plural(c.days, "день", "дні", "днів")} без відповіді`} aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} className={i < c.days ? (c.days >= 7 && i >= 7 ? "late" : "past") : ""} />)}</div>}
                  <div className="foot-l" style={{ marginTop: 8 }}><span className="muted">{c.status === "submitted" ? (c.days ? `${c.days} ${plural(c.days, "день", "дні", "днів")}` : "сьогодні") : c.sent}{c.notes && ", є нотатка"}</span>
                    <select value={c.status} aria-label={`Стан: ${c.title}, ${c.company}`} onChange={(e) => move(c.id, e.target.value)}>{Object.entries(NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                </article>
              ))}
              {!mine.length && <p className="muted small" style={{ padding: "0 6px" }}>{col.name === "Офер" ? "Сюди ми й ідемо" : "Перетягни сюди"}</p>}
            </section>
          );
        })}
      </div>
      {cur && <Details key={cur.id} c={cur} close={() => setOpen(null)} move={(s) => move(cur.id, s)} saved={(notes) => setList((l) => l.map((x) => (x.id === cur.id ? { ...x, notes } : x)))} />}
    </>
  );
}

function Details({ c, close, move, saved }: { c: Card; close: () => void; move: (s: string) => void; saved: (n: string) => void }) {
  const box = useRef<HTMLDialogElement>(null), [notes, setNotes] = useState(c.notes), [state, setState] = useState<"" | "busy" | "ok" | "bad">(""), timer = useRef<ReturnType<typeof setTimeout>>(undefined), last = useRef(c.notes);
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  const save = async (v: string) => { clearTimeout(timer.current); if (v === last.current) return; last.current = v; setState("busy"); try { await saveNotesNow(c.id, v); saved(v.trim()); setState("ok"); } catch { last.current = ""; setState("bad"); } };
  return (
    <dialog ref={box} className="peekp" aria-label={c.title} onClose={() => { void save(notes); close(); }} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
      <div>
        <div className="between"><span className="muted small">Подано {c.sent}</span><button className="btn quiet sm icon" aria-label="Закрити" onClick={() => box.current!.close()}><Icon name="close" /></button></div>
        <h2 style={{ fontSize: 28, margin: "8px 0 4px" }}>{c.title}</h2><p>{c.company}</p>
        <div className="row"><Link className="btn sm" href={jobHref(c.jobId)}>{["viewed", "screen", "interview", "final"].includes(c.status) ? "Підготовка і текст" : "Вакансія і текст"}</Link><a className="btn ghost sm" href={c.url} target="_blank" rel="noopener noreferrer">Оригінал<Icon name="out" size={17} /></a></div>
        <fieldset><legend>Стан</legend><div className="pills">{Object.entries(NAME).map(([k, v]) => <label key={k}><input type="radio" name="status" checked={c.status === k} onChange={() => move(k)} /><span>{v}</span></label>)}</div></fieldset>
        <label htmlFor="notes">Нотатки</label>
        <textarea id="notes" rows={7} maxLength={4000} value={notes} placeholder="Ім’я рекрутера, дата дзвінка, про що домовилися" onChange={(e) => { const v = e.target.value; setNotes(v); clearTimeout(timer.current); timer.current = setTimeout(() => save(v), 800); }} onBlur={() => save(notes)} />
        <p className="hint" role="status">{{ "": "Зберігається саме", busy: "Зберігаємо…", ok: "Збережено", bad: "Не вдалося зберегти, спробуй ще раз" }[state]}</p>
      </div>
    </dialog>
  );
}
