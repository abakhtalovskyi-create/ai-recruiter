"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { moveApp, moveBack, saveNotesNow } from "@/app/actions";
import { jobHref } from "@/lib/href";
import { Icon } from "./icons";
import { useToast } from "./toast";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

export interface Card { id: string; jobId: string; title: string; company: string; url: string; status: string; days: number; sent: string; notes: string; due: boolean }
const NAME: Record<string, string> = { submitted: msg("Sent"), viewed: msg("Viewed"), screen: msg("Screening"), interview: msg("Interview"), final: msg("Final"), offer: msg("Offer"), rejected: msg("Rejected"), ghosted: msg("No answer"), withdrawn: msg("Withdrawn") };
const COLS: { name: string; to: string; has: string[] }[] = [
  { name: msg("Waiting"), to: "submitted", has: ["submitted", "viewed"] }, { name: msg("Talking"), to: "screen", has: ["screen"] }, { name: msg("Interview"), to: "interview", has: ["interview", "final"] },
  { name: msg("Offer"), to: "offer", has: ["offer"] }, { name: msg("Finished"), to: "rejected", has: ["rejected", "ghosted", "withdrawn"] },
];

export function Board({ cards }: { cards: Card[] }) {
  const t = useT();
  const [list, setList] = useState(cards), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null);
  const toast = useToast(), [, start] = useTransition();
  useEffect(() => setList(cards), [cards]);
  const move = (id: string, status: string) => {
    const c = list.find((x) => x.id === id), before = list;
    if (!c || c.status === status) return;
    setList(list.map((x) => (x.id === id ? { ...x, status, due: false } : x)));
    start(async () => {
      const was = await moveApp(id, status).catch(() => null);
      if (!was) { setList(before); toast(t("We couldn’t change the status. Try again."), { bad: true }); return; }
      toast(status === "offer" ? t("An offer from {company}. Congratulations!", { company: c.company }) : `${c.company}: ${t(NAME[status]!).toLowerCase()}`, { undo: () => { setList(before); start(() => moveBack(id, was)); } });
    });
  };
  const cur = list.find((c) => c.id === open);
  return (
    <>
      <div className="board">
        {COLS.map((col) => {
          const mine = list.filter((c) => col.has.includes(c.status));
          return (
            <section key={col.name} className={`col ${over === col.name ? "over" : ""} ${mine.length ? "" : "empty"}`} aria-label={`${t(col.name)}: ${mine.length}`}
              onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(col.name); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); const c = list.find((x) => x.id === drag); if (c && !col.has.includes(c.status)) move(c.id, col.to); setDrag(null); }}>
              <h2>{t(col.name)}<span>{mine.length}</span></h2>
              {mine.map((c) => (
                <article key={c.id} className={`app-card ${drag === c.id ? "drag" : ""}`} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); setDrag(c.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
                  <h3><button onClick={() => setOpen(c.id)}>{c.title}</button></h3>
                  <p>{c.company}</p>
                  {c.status === "submitted" && <div className="days" title={t("{days} {days, plural, one{day} other{days}} without an answer", { days: c.days })} aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} className={i < c.days ? (c.days >= 7 && i >= 7 ? "late" : "past") : ""} />)}</div>}
                  <div className="foot-l" style={{ marginTop: 8 }}><span className="muted">{c.status === "submitted" ? (c.days ? t("{days} {days, plural, one{day} other{days}}", { days: c.days }) : t("today")) : c.sent}{c.notes && t(", has a note")}</span>
                    <select value={c.status} aria-label={t("Status: {title}, {company}", { title: c.title, company: c.company })} onChange={(e) => move(c.id, e.target.value)}>{Object.entries(NAME).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></div>
                </article>
              ))}
              {!mine.length && <p className="muted small" style={{ padding: "0 6px" }}>{col.has.includes("offer") ? t("This is where we’re going") : t("Drag it here")}</p>}
            </section>
          );
        })}
      </div>
      {cur && <Details key={cur.id} c={cur} close={() => setOpen(null)} move={(s) => move(cur.id, s)} saved={(notes) => setList((l) => l.map((x) => (x.id === cur.id ? { ...x, notes } : x)))} />}
    </>
  );
}

function Details({ c, close, move, saved }: { c: Card; close: () => void; move: (s: string) => void; saved: (n: string) => void }) {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null), [notes, setNotes] = useState(c.notes), [state, setState] = useState<"" | "busy" | "ok" | "bad">(""), timer = useRef<ReturnType<typeof setTimeout>>(undefined), last = useRef(c.notes);
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  const save = async (v: string) => { clearTimeout(timer.current); if (v === last.current) return; last.current = v; setState("busy"); try { await saveNotesNow(c.id, v); saved(v.trim()); setState("ok"); } catch { last.current = ""; setState("bad"); } };
  return (
    <dialog ref={box} className="peekp" aria-label={c.title} onClose={() => { void save(notes); close(); }} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
      <div>
        <div className="between"><span className="muted small">{t("Sent {sent}", { sent: c.sent })}</span><button className="btn quiet sm icon" aria-label={t("Close")} onClick={() => box.current!.close()}><Icon name="close" /></button></div>
        <h2 style={{ fontSize: 28, margin: "8px 0 4px" }}>{c.title}</h2><p>{c.company}</p>
        <div className="row"><Link className="btn sm" href={jobHref(c.jobId)}>{["viewed", "screen", "interview", "final"].includes(c.status) ? t("Preparation and letter") : t("Job and letter")}</Link><a className="btn ghost sm" href={c.url} target="_blank" rel="noopener noreferrer">{rich(t, "Original{icon}", { icon: <Icon name="out" size={17} /> })}</a></div>
        <fieldset><legend>{t("Status")}</legend><div className="pills">{Object.entries(NAME).map(([k, v]) => <label key={k}><input type="radio" name="status" checked={c.status === k} onChange={() => move(k)} /><span>{t(v)}</span></label>)}</div></fieldset>
        <label htmlFor="notes">{t("Notes")}</label>
        <textarea id="notes" rows={7} maxLength={4000} value={notes} placeholder={t("The recruiter’s name, the date of the call, what you agreed on")} onChange={(e) => { const v = e.target.value; setNotes(v); clearTimeout(timer.current); timer.current = setTimeout(() => save(v), 800); }} onBlur={() => save(notes)} />
        <p className="hint" role="status">{{ "": t("Saves by itself"), busy: t("Saving…"), ok: t("Saved"), bad: t("We couldn’t save it, try again") }[state]}</p>
      </div>
    </dialog>
  );
}
