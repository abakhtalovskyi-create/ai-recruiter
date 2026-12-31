"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { SKIP_REASONS } from "@air/core/src/score/feedback";
import { applyNow, decideNow, draftNow, editDraftNow, unapplyNow } from "@/app/actions";
import type { PayInfo } from "@/lib/pay";
import { Icon } from "./icons";
import { PaySheet } from "./pay";
import { Sheet, type SheetState, useSheet } from "./sheet";
import { useToast } from "./toast";

/** The list knows what comes before and after the open vacancy, in the order and filter the person chose. */
export interface Order { at: number; total: number; /** Moves along the list; on a phone it does not pile up steps for the Back button. */ step: (by: 1 | -1) => void; /** To the next one nobody decided about yet. */ onward: () => void; toList: () => void; hasNext: boolean }
export const OrderCtx = createContext<Order | null>(null);

export interface DocLine { text: string; facts: string[] }
export interface LetterData { lines: DocLine[]; edited?: string; cvLines: string[]; dropped: string[]; template: boolean }
export interface Plan { /** Free letters are counted for this person. */ counted: boolean; left: number; info: PayInfo | null; pitch: string[]; weak: boolean }

interface Room {
  id: string; source: string; letter: LetterData | null; sent: string | null; decision?: string; closed: boolean;
  busy: boolean; secs: number; write: () => void; text: string; plain: string; type: (v: string) => void; edit: boolean; setEdit: (v: boolean) => void; saved: boolean;
  copy: (go: boolean) => void; asked: boolean; notYet: () => void; mark: () => void; decide: (what: "skip" | "save" | null, reason?: string) => void; skip: SheetState; more: SheetState; url: string; plan: Plan;
}
const Ctx = createContext<Room | null>(null);
const useRoom = () => useContext(Ctx)!;

/** Works at once inside the tap, so the browser still lets us open the vacancy afterwards. */
function copyNow(text: string): boolean {
  const t = document.createElement("textarea");
  t.value = text; t.style.cssText = "position:fixed;top:0;opacity:0"; t.readOnly = true; document.body.append(t);
  t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* the caller shows what to do */ }
  t.remove();
  return ok;
}

/** Everything one can do with a vacancy, shared by the bar on top, the letter, and the bar under the thumb. */
export function JobRoom({ id, url, source, decision: decided, sent, closed, letter, plan, auto, children }: {
  id: string; url: string; source: string; decision?: string; sent: string | null; closed: boolean; letter: LetterData | null; plan: Plan; /** Back from the bank: write right away. */ auto: boolean; children: React.ReactNode;
}) {
  const [decision, setDecision] = useState(decided), [, start] = useTransition(), toast = useToast(), order = useContext(OrderCtx), pay = useSheet(), skip = useSheet(), more = useSheet(), router = useRouter();
  const [busy, setBusy] = useState(false), [secs, setSecs] = useState(0), [saved, setSaved] = useState(true), [asked, setAsked] = useState(false);
  const plain = letter?.lines.map((l) => l.text).join(" ") ?? "", edited = letter?.edited;
  const [edit, setEdit] = useState(edited != null), [text, setText] = useState(edited ?? plain), timer = useRef<ReturnType<typeof setTimeout>>(undefined), key = `air_asked:${id}`;
  useEffect(() => setDecision(decided), [decided]);
  useEffect(() => { setText(edited ?? plain); setEdit(edited != null); }, [plain, edited]);
  useEffect(() => { try { setAsked(!!localStorage.getItem(key)); } catch { /* private mode */ } }, [key]);
  useEffect(() => { if (!busy) return; const t0 = Date.now(), h = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 500); return () => { clearInterval(h); setSecs(0); }; }, [busy]);
  // The page only grows long enough to scroll to once the text is there.
  const waited = useRef(false);
  useEffect(() => { if (busy) waited.current = true; else if (waited.current && letter) { waited.current = false; document.getElementById("draft")?.scrollIntoView({ block: "start" }); } }, [busy, letter]);
  const remember = (on: boolean) => { setAsked(on); try { if (on) localStorage.setItem(key, "1"); else localStorage.removeItem(key); } catch { /* private mode */ } };

  const write = useCallback(async () => {
    setBusy(true); document.getElementById("draft")?.scrollIntoView({ block: "start" });
    try {
      const r = await draftNow(id);
      if (r.needPay) pay.open();
      else if (r.error) toast(r.error, { bad: true });
      else if (r.left === 0) toast("Це був третій безкоштовний відгук");
    } catch { toast("Не вдалося скласти текст. Перевір інтернет і спробуй ще раз.", { bad: true }); }
    setBusy(false);
  }, [id, pay, toast]);
  const began = useRef(false);
  useEffect(() => {
    if (!auto || began.current) return;
    began.current = true;
    const u = new URL(location.href); u.searchParams.delete("write"); history.replaceState(history.state, "", u);
    if (!letter || letter.template) void write();
  }, [auto, letter, write]);

  const decide = (what: "skip" | "save" | null, reason?: string) => {
    const was = decision; setDecision(what ?? undefined);
    start(async () => { try { await decideNow(id, what, reason); } catch { setDecision(was); toast("Не вдалося зберегти. Перевір інтернет.", { bad: true }); } });
  };
  const type = (v: string) => { setText(v); setSaved(false); clearTimeout(timer.current); timer.current = setTimeout(async () => { setSaved(await editDraftNow(id, v === plain ? "" : v).catch(() => false)); }, 700); };
  const copy = async (go: boolean) => {
    let ok = copyNow(text);
    if (!ok) try { await navigator.clipboard.writeText(text); ok = true; } catch { /* below */ }
    if (!ok) { toast("Браузер не дав скопіювати. Виділи текст вручну.", { bad: true }); setEdit(true); return; }
    toast(go ? "Текст скопійовано, встав його у відгук" : "Текст скопійовано");
    if (go) { window.open(url, "_blank", "noopener"); remember(true); }
  };
  const mark = () => start(async () => {
    try { await applyNow(id); remember(false); toast("Заявку додано. За тиждень підкажемо, чи час нагадати", { undo: () => { void unapplyNow(id); } }); }
    catch { toast("Не вдалося зберегти. Перевір інтернет.", { bad: true }); }
  });
  const no = (k: string) => skip.close(() => { decide("skip", k); toast("Приховали. Подібних буде менше.", { undo: () => { void decideNow(id, null).then(() => router.refresh()); } }); order?.onward(); });

  // A sideways swipe turns the page like the "next" button does. It never decides anything.
  const from = useRef<{ x: number; y: number } | null>(null);
  return (
    <Ctx.Provider value={{ id, source, letter, sent, decision, closed, busy, secs, write, text, plain, type, edit, setEdit, saved, copy, asked, notYet: () => remember(false), mark, decide, skip, more, url, plan }}>
      <article className="job" onTouchStart={(e) => { const t = e.touches[0]!; from.current = e.touches.length === 1 && t.clientX > 28 && t.clientX < innerWidth - 28 && !(e.target as HTMLElement).closest("textarea,dialog,input") ? { x: t.clientX, y: t.clientY } : null; }}
        onTouchEnd={(e) => { const a = from.current, t = e.changedTouches[0]!; from.current = null; if (!a || !order || getSelection()?.toString()) return; const dx = t.clientX - a.x, dy = t.clientY - a.y; if (Math.abs(dx) > 80 && Math.abs(dx) > 2.2 * Math.abs(dy)) order.step(dx < 0 ? 1 : -1); }}>
        {children}
      </article>
      <Bar />
      <Sheet s={skip} label="Чому не те?">
        <h2>Чому не те?</h2><p className="muted">Наступні добірки це врахують.</p>
        <div className="choices">{Object.entries(SKIP_REASONS).map(([k, t]) => <button key={k} onClick={() => no(k)}>{t}</button>)}</div>
      </Sheet>
      <Sheet s={more} label="Ще" className="more"><div>
        <a href={url} target="_blank" rel="noopener noreferrer"><Icon name="out" />Відкрити на {source}</a>
        {!sent && <button onClick={() => more.close(mark)}><Icon name="check" />Уже подано без нашого тексту</button>}
        {letter && <button onClick={() => more.close(() => copy(false))}><Icon name="cv" />Лише скопіювати текст</button>}
        {letter && <button onClick={() => more.close(write)}><Icon name="undo" />Скласти текст заново</button>}
        {letter && !sent && decision !== "skip" && <button onClick={() => more.close(skip.open)}><Icon name="close" />Не те, приховати</button>}
      </div></Sheet>
      {plan.info && <PaySheet s={pay} info={plan.info} jobId={id} pitch={plan.pitch} weak={plan.weak} />}
    </Ctx.Provider>
  );
}

const left = (p: Plan) => (p.counted ? (p.left ? (p.left === 1 ? "останній безкоштовний" : `безкоштовно, ще ${p.left} з 3`) : "за підпискою") : "");

/** One row on top: on a phone only the way back and what is not the main thing, on a computer all of it. */
export function TopBar() {
  const r = useRoom(), order = useContext(OrderCtx), saved = r.decision === "save";
  return (
    <div className="act">
      {order && <button className="btn quiet sm only-phone to-list" onClick={order.toList}><Icon name="back" />Список</button>}
      {order && order.at >= 0 && <span className="only-phone muted small at">{order.at + 1} з {order.total}</span>}
      <span className="only-wide row">{r.letter ? <button className="btn" onClick={() => r.copy(true)}>Скопіювати і відкрити вакансію</button> : <button className="btn" onClick={r.write} disabled={r.busy}>{r.busy ? "Складаємо…" : "Скласти відгук"}</button>}
        {!r.letter && <a className="btn ghost" href={r.url} target="_blank" rel="noopener noreferrer">Відкрити на {r.source}<Icon name="out" size={17} /></a>}{!r.letter && r.plan.counted && <span className="muted small">{left(r.plan)}</span>}</span>
      <span className="sp only-wide" />
      {!r.sent && (r.decision === "skip" ? <button className="btn ghost sm" onClick={() => r.decide(null)}>Повернути до списку</button>
        : <><button className="btn quiet save" aria-pressed={saved} onClick={() => r.decide(saved ? null : "save")}><Icon name={saved ? "check" : "bookmark"} size={18} /><span>{saved ? "Збережено" : "Зберегти"}</span></button>
          <button className="btn quiet only-wide" onClick={r.skip.open}>Не те</button></>)}
      <button className="btn quiet icon only-phone" aria-label="Ще дії" onClick={r.more.open}><Icon name="more" /></button>
    </div>
  );
}

/** Under the thumb: the one step that comes next, and it changes as the person goes on. */
function Bar() {
  const r = useRoom(), order = useContext(OrderCtx);
  const next = order && <button className={`btn ghost ${r.letter ? "slim" : ""}`} aria-label="Далі" onClick={() => order.step(1)} disabled={!order.hasNext}>{!r.letter && "Далі"}<Icon name="next" size={r.letter ? 20 : 17} /></button>;
  const no = !r.letter && !r.sent && r.decision !== "skip" && <button className="btn ghost" onClick={r.skip.open}>Не те</button>;
  return (
    <div className="jobbar">
      {r.sent ? <button className="btn" onClick={() => order?.onward()}>Наступна вакансія<Icon name="next" size={17} /></button>
        : r.asked && r.letter ? <><span className="ask-sent">Відгук надіслано?</span><button className="btn ghost" onClick={r.notYet}>Ще ні</button><button className="btn" onClick={r.mark}>Так, надіслано</button></>
          : <>{no}<button className="btn" disabled={r.busy} onClick={() => (r.letter ? r.copy(true) : r.write())}>{r.busy ? `Складаємо… ${r.secs} с` : r.letter ? "Скопіювати й відкрити" : <span>Скласти відгук{r.plan.counted && <small>{left(r.plan)}</small>}</span>}</button>{next}</>}
    </div>
  );
}

/** The letter: every sentence about the person shows the fact it stands on. */
export function Letter() {
  const r = useRoom(), [on, setOn] = useState<number | null>(null), { letter } = r;
  if (r.busy) return <div className="doc" role="status"><div className="letter write">{[94, 82, 97, 60].map((w) => <i key={w} style={{ width: `${w}%` }} />)}</div><p className="why">Беремо твої факти й вимоги вакансії. Минуло {r.secs} с, зазвичай до двох хвилин.</p></div>;
  if (!letter) return (
    <div className="doc">
      <p style={{ maxWidth: "56ch" }}>Складемо текст мовою вакансії лише з підтверджених фактів. Під кожним реченням буде видно, звідки воно.</p>
      <div className="row only-wide"><button className="btn" onClick={r.write}>Скласти відгук</button>{!r.sent && <button className="btn quiet" onClick={r.mark}>Уже подано без нього</button>}{r.plan.counted && <span className="muted small">{left(r.plan)}</span>}</div>
    </div>
  );
  const { lines } = letter;
  return (
    <div className="doc">
      {r.edit ? <textarea id="msg" aria-label="Текст відгуку" value={r.text} onChange={(e) => r.type(e.target.value)} rows={8} />
        : <div className="letter" id="msg">{lines.map((l, i) => l.facts.length
          ? <span key={i}><span role="button" tabIndex={0} className={`s ${on === i ? "on" : ""}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)}>{l.text}</span> </span> : <span key={i}>{l.text} </span>)}</div>}
      <p className="why">{r.edit ? <span className="muted">{r.saved ? "Збережено. Надсилатиметься твоя версія." : "Зберігаємо…"} {r.text !== r.plain && <button className="link" onClick={() => { r.type(r.plain); r.setEdit(false); }}>Повернути початкову</button>}</span>
        : on != null && lines[on]?.facts.length ? <><b>Звідки це:</b> {lines[on]!.facts.join(" ")}</> : <span className="muted">Торкнися підкресленого речення, щоб побачити факт, на якому воно тримається.</span>}</p>
      {letter.template && <p className="why">Це простий варіант, складений без AI.{r.plan.counted && " У три безкоштовні не рахуємо."} <button className="link" onClick={r.write}>Спробувати з AI</button></p>}
      <div className="row">
        <button className="btn only-wide" onClick={() => r.copy(true)}>Скопіювати і відкрити вакансію</button>
        {!r.edit && <button className="btn ghost" onClick={() => r.setEdit(true)}><Icon name="edit" size={18} />Редагувати</button>}
        <button className="btn quiet only-wide" onClick={() => r.copy(false)}>Лише скопіювати</button>
        <button className="btn quiet only-wide" onClick={r.write}>Скласти заново</button>
      </div>
      {!r.sent && <div className="line only-wide" style={{ borderBottom: 0, paddingBottom: 0, marginTop: 10, borderTop: "1px solid var(--line-2)" }}>
        <span><b>{r.asked ? "Відгук надіслано?" : "Коли надішлеш, познач"}</b><p className="muted small">За тиждень підкажемо, чи час нагадати про себе.</p></span>
        <button className={r.asked ? "btn" : "btn ghost"} onClick={r.mark}>Заявку надіслано</button></div>}
      {letter.cvLines.length > 0 && <details style={{ marginTop: 16 }}><summary><b>Що підняти вище в резюме під цю вакансію</b></summary><ul style={{ marginTop: 10 }}>{letter.cvLines.map((l, i) => <li key={i}>{l}</li>)}</ul></details>}
      {letter.dropped.length > 0 && <details style={{ marginTop: 10 }}><summary><b>Що ми викреслили</b></summary><p className="muted small" style={{ marginTop: 8 }}>Ці речення не спиралися на твої факти, тому в текст не потрапили.</p><ul>{letter.dropped.map((l, i) => <li key={i} style={{ textDecoration: "line-through", color: "var(--ink-2)" }}>{l}</li>)}</ul></details>}
      {r.plan.counted && r.plan.left === 0 && r.plan.info && <p className="muted small" style={{ margin: "16px 0 0" }}>Безкоштовні відгуки використано. Далі від 300 ₴ на місяць. <Link href="/app/billing">Що входить</Link></p>}
    </div>
  );
}

/** Rows a phone keeps folded: what already matches needs no attention. */
export function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  return <div className={`fold ${on ? "on" : ""}`}><button className="only-phone" aria-expanded={on} onClick={() => setOn(!on)}>{label}<Icon name="down" size={18} /></button><div>{children}</div></div>;
}
