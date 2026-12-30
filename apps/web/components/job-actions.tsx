"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SKIP_REASONS } from "@air/core/src/score/feedback";
import { applyNow, decideNow, draftNow, editDraftNow, unapplyNow } from "@/app/actions";
import { Icon } from "./icons";
import { useToast } from "./toast";

/** Closes on a click elsewhere and on Escape. */
export function Menu({ label, children, className = "btn ghost sm" }: { label: React.ReactNode; children: (close: () => void) => React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", off); addEventListener("keydown", off);
    return () => { removeEventListener("pointerdown", off); removeEventListener("keydown", off); };
  }, [open]);
  return <div className="menu" ref={box}><button type="button" className={className} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}>{label}</button>{open && <div>{children(() => setOpen(false))}</div>}</div>;
}

export function JobActions({ id, url, source, decision, sent, next }: { id: string; url: string; source: string; decision?: string; sent: boolean; next: string | null }) {
  const [state, setState] = useState(decision), [, start] = useTransition(), toast = useToast(), router = useRouter();
  useEffect(() => setState(decision), [decision]);
  const set = (what: "skip" | "save" | null, reason?: string) => {
    const was = state; setState(what ?? undefined);
    start(async () => { try { await decideNow(id, what, reason); } catch { setState(was); toast("Не вдалося зберегти. Перевір інтернет.", { bad: true }); } });
  };
  return (
    <div className="act">
      <Link className="btn quiet sm icon only-phone" href="/app/jobs" aria-label="До списку"><Icon name="back" /></Link>
      <a className="btn sm" href={url} target="_blank" rel="noopener noreferrer">Відкрити на {source}<Icon name="out" size={17} /></a>
      <span className="sp" />
      {!sent && (state === "skip"
        ? <button className="btn ghost sm" onClick={() => set(null)}>Повернути до списку</button>
        : <>
          <button className="btn ghost sm" aria-pressed={state === "save"} onClick={() => { set(state === "save" ? null : "save"); }}><Icon name={state === "save" ? "check" : "bookmark"} size={17} />{state === "save" ? "Збережено" : "Зберегти"}</button>
          <Menu label="Не те">{(close) => <>
            <p className="muted small">Чому? Добірка врахує</p>
            {Object.entries(SKIP_REASONS).map(([k, t]) => <button key={k} onClick={() => { close(); set("skip", k); toast("Приховали. Подібних буде менше.", { undo: () => set(null) }); if (next) router.push(next, { scroll: false }); }}>{t}</button>)}
          </>}</Menu>
        </>)}
    </div>
  );
}

export interface DocLine { text: string; facts: string[] }

/** The letter: every sentence about the person shows the fact it stands on. */
export function Letter({ id, url, lines, edited, cvLines, dropped, template, sent }: { id: string; url: string; lines: DocLine[] | null; edited?: string; cvLines: string[]; dropped: string[]; template: boolean; sent: string | null }) {
  const [on, setOn] = useState<number | null>(null), [edit, setEdit] = useState(edited != null), [text, setText] = useState(edited ?? lines?.map((l) => l.text).join(" ") ?? "");
  const [busy, setBusy] = useState(false), [secs, setSecs] = useState(0), [saved, setSaved] = useState(true), [asked, setAsked] = useState(false);
  const toast = useToast(), timer = useRef<ReturnType<typeof setTimeout>>(undefined), [, start] = useTransition();
  const plain = lines?.map((l) => l.text).join(" ") ?? "";
  useEffect(() => { setText(edited ?? plain); setEdit(edited != null); }, [plain, edited]);
  useEffect(() => { if (!busy) return; const t0 = Date.now(), h = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 500); return () => { clearInterval(h); setSecs(0); }; }, [busy]);
  const write = async () => {
    setBusy(true);
    try { const r = await draftNow(id); if (r?.error) toast(r.error, { bad: true }); } catch { toast("Не вдалося скласти текст. Спробуй ще раз.", { bad: true }); }
    setBusy(false);
  };
  const type = (v: string) => {
    setText(v); setSaved(false); clearTimeout(timer.current);
    timer.current = setTimeout(async () => { setSaved(await editDraftNow(id, v === plain ? "" : v).catch(() => false)); }, 700);
  };
  const copy = async (go: boolean) => {
    try { await navigator.clipboard.writeText(text); toast("Текст скопійовано"); } catch { toast("Браузер не дав скопіювати. Виділи текст вручну.", { bad: true }); setEdit(true); return; }
    if (go) { window.open(url, "_blank", "noopener"); setAsked(true); }
  };
  const mark = () => start(async () => { await applyNow(id); toast("Заявку додано в трекер", { undo: () => { void unapplyNow(id); } }); });

  if (busy) return <div className="doc" role="status"><div className="letter write">{[94, 82, 97, 60].map((w) => <i key={w} style={{ width: `${w}%` }} />)}</div><p className="why">Беремо твої факти й вимоги вакансії. Минуло {secs} с, зазвичай до двох хвилин.</p></div>;
  if (!lines) return (
    <div className="doc">
      <p style={{ maxWidth: "56ch" }}>Складемо текст мовою вакансії лише з підтверджених фактів. Під кожним реченням буде видно, звідки воно.</p>
      <div className="row"><button className="btn" onClick={write}>Скласти відгук</button>{!sent && <button className="btn quiet" onClick={mark}>Уже подано без нього</button>}</div>
    </div>
  );
  return (
    <div className="doc">
      {edit ? <textarea id="msg" aria-label="Текст відгуку" value={text} onChange={(e) => type(e.target.value)} rows={8} />
        : <div className="letter" id="msg">{lines.map((l, i) => l.facts.length
          ? <span key={i}><span role="button" tabIndex={0} className={`s ${on === i ? "on" : ""}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)}>{l.text}</span> </span> : <span key={i}>{l.text} </span>)}</div>}
      <p className="why">{edit ? <span className="muted">{saved ? "Збережено. Надсилатиметься твоя версія." : "Зберігаємо…"} {text !== plain && <button className="link" onClick={() => { setText(plain); setEdit(false); void editDraftNow(id, "").then(() => setSaved(true)); }}>Повернути початкову</button>}</span>
        : on != null && lines[on]?.facts.length ? <><b>Звідки це:</b> {lines[on]!.facts.join(" ")}</> : <span className="muted">Обери підкреслене речення, щоб побачити факт, на якому воно тримається.</span>}</p>
      <div className="row">
        <button className="btn" onClick={() => copy(true)}>Скопіювати і відкрити вакансію</button>
        <button className="btn ghost" onClick={() => copy(false)}>Лише скопіювати</button>
        {!edit && <button className="btn ghost" onClick={() => setEdit(true)}><Icon name="edit" size={18} />Редагувати</button>}
        <button className="btn quiet" onClick={write}>Скласти заново</button>
      </div>
      {!sent && <div className="line" style={{ borderBottom: 0, paddingBottom: 0, marginTop: 10, borderTop: "1px solid var(--line-2)" }}>
        <span><b>{asked ? "Відгук надіслано?" : "Коли надішлеш, познач"}</b><p className="muted small">За тиждень підкажемо, чи час нагадати про себе.</p></span>
        <button className={asked ? "btn" : "btn ghost"} onClick={mark}>Заявку надіслано</button></div>}
      {cvLines.length > 0 && <details style={{ marginTop: 16 }}><summary><b>Що підняти вище в резюме під цю вакансію</b></summary><ul style={{ marginTop: 10 }}>{cvLines.map((l, i) => <li key={i}>{l}</li>)}</ul></details>}
      {dropped.length > 0 && <details style={{ marginTop: 10 }}><summary><b>Що ми викреслили</b></summary><p className="muted small" style={{ marginTop: 8 }}>Ці речення не спиралися на твої факти, тому в текст не потрапили.</p><ul>{dropped.map((l, i) => <li key={i} style={{ textDecoration: "line-through", color: "var(--ink-3)" }}>{l}</li>)}</ul></details>}
      {template && <p className="muted small" style={{ margin: "14px 0 0" }}>Складено за шаблоном із твоїх фактів, без AI.</p>}
    </div>
  );
}
