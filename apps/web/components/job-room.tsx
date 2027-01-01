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
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";
import type { W } from "@/lib/t";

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
  const t = useT();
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
      else if (r.left === 0) toast(t("That was your third free letter"));
    } catch { toast(t("We couldn’t write the letter. Check your internet connection and try again."), { bad: true }); }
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
    start(async () => { try { await decideNow(id, what, reason); } catch { setDecision(was); toast(t("We couldn’t save it. Check your internet connection."), { bad: true }); } });
  };
  const type = (v: string) => { setText(v); setSaved(false); clearTimeout(timer.current); timer.current = setTimeout(async () => { setSaved(await editDraftNow(id, v === plain ? "" : v).catch(() => false)); }, 700); };
  const copy = async (go: boolean) => {
    let ok = copyNow(text);
    if (!ok) try { await navigator.clipboard.writeText(text); ok = true; } catch { /* below */ }
    if (!ok) { toast(t("The browser didn’t let us copy. Select the text by hand."), { bad: true }); setEdit(true); return; }
    toast(go ? t("The text is copied, paste it into the application") : t("Text copied"));
    if (go) { window.open(url, "_blank", "noopener"); remember(true); }
  };
  const mark = () => start(async () => {
    try { await applyNow(id); remember(false); toast(t("The application is added. In a week we’ll tell you whether it’s time to follow up"), { undo: () => { void unapplyNow(id); } }); }
    catch { toast(t("We couldn’t save it. Check your internet connection."), { bad: true }); }
  });
  const no = (k: string) => skip.close(() => { decide("skip", k); toast(t("Hidden. There will be fewer like this."), { undo: () => { void decideNow(id, null).then(() => router.refresh()); } }); order?.onward(); });

  // A sideways swipe turns the page like the "next" button does. It never decides anything.
  const from = useRef<{ x: number; y: number } | null>(null);
  return (
    <Ctx.Provider value={{ id, source, letter, sent, decision, closed, busy, secs, write, text, plain, type, edit, setEdit, saved, copy, asked, notYet: () => remember(false), mark, decide, skip, more, url, plan }}>
      <article className="job" onTouchStart={(e) => { const t = e.touches[0]!; from.current = e.touches.length === 1 && t.clientX > 28 && t.clientX < innerWidth - 28 && !(e.target as HTMLElement).closest("textarea,dialog,input") ? { x: t.clientX, y: t.clientY } : null; }}
        onTouchEnd={(e) => { const a = from.current, t = e.changedTouches[0]!; from.current = null; if (!a || !order || getSelection()?.toString()) return; const dx = t.clientX - a.x, dy = t.clientY - a.y; if (Math.abs(dx) > 80 && Math.abs(dx) > 2.2 * Math.abs(dy)) order.step(dx < 0 ? 1 : -1); }}>
        {children}
      </article>
      <Bar />
      <Sheet s={skip} label={t("What’s wrong with it?")}>
        <h2>{t("What’s wrong with it?")}</h2><p className="muted">{t("The next lists will take it into account.")}</p>
        <div className="choices">{Object.entries(SKIP_REASONS).map(([k, name]) => <button key={k} onClick={() => no(k)}>{t(name)}</button>)}</div>
      </Sheet>
      <Sheet s={more} label={t("More")} className="more"><div>
        <a href={url} target="_blank" rel="noopener noreferrer">{rich(t, "{icon}Open on {source}", { icon: <Icon name="out" />, source })}</a>
        {!sent && <button onClick={() => more.close(mark)}>{rich(t, "{icon}I’ve already applied without your text", { icon: <Icon name="check" /> })}</button>}
        {letter && <button onClick={() => more.close(() => copy(false))}>{rich(t, "{icon}Only copy the text", { icon: <Icon name="cv" /> })}</button>}
        {letter && <button onClick={() => more.close(write)}>{rich(t, "{icon}Write the letter again", { icon: <Icon name="undo" /> })}</button>}
        {letter && !sent && decision !== "skip" && <button onClick={() => more.close(skip.open)}>{rich(t, "{icon}Not for me, hide it", { icon: <Icon name="close" /> })}</button>}
      </div></Sheet>
      {plan.info && <PaySheet s={pay} info={plan.info} jobId={id} pitch={plan.pitch} weak={plan.weak} />}
    </Ctx.Provider>
  );
}

const left = (t: W, p: Plan) => (p.counted ? (p.left ? (p.left === 1 ? t("the last free one") : t("free, {left} of 3 left", { left: p.left })) : t("with a subscription")) : "");

/** One row on top: on a phone only the way back and what is not the main thing, on a computer all of it. */
export function TopBar() {
  const t = useT();
  const r = useRoom(), order = useContext(OrderCtx), saved = r.decision === "save";
  return (
    <div className="act">
      {order && <button className="btn quiet sm only-phone to-list" onClick={order.toList}>{rich(t, "{icon}List", { icon: <Icon name="back" /> })}</button>}
      {order && order.at >= 0 && <span className="only-phone muted small at">{t("{at} of {total}", { at: order.at + 1, total: order.total })}</span>}
      <span className="only-wide row">{r.letter ? <button className="btn" onClick={() => r.copy(true)}>{t("Copy and open the job")}</button> : <button className="btn" onClick={r.write} disabled={r.busy}>{r.busy ? t("Writing…") : t("Write a letter")}</button>}
        {!r.letter && <a className="btn ghost" href={r.url} target="_blank" rel="noopener noreferrer">{rich(t, "Open on {source}{icon}", { source: r.source, icon: <Icon name="out" size={17} /> })}</a>}{!r.letter && r.plan.counted && <span className="muted small">{left(t, r.plan)}</span>}</span>
      <span className="sp only-wide" />
      {!r.sent && (r.decision === "skip" ? <button className="btn ghost sm" onClick={() => r.decide(null)}>{t("Back to the list")}</button>
        : <><button className="btn quiet save" aria-pressed={saved} onClick={() => r.decide(saved ? null : "save")}><Icon name={saved ? "check" : "bookmark"} size={18} /><span>{saved ? t("Saved") : t("Save")}</span></button>
          <button className="btn quiet only-wide" onClick={r.skip.open}>{t("Not for me")}</button></>)}
      <button className="btn quiet icon only-phone" aria-label={t("More actions")} onClick={r.more.open}><Icon name="more" /></button>
    </div>
  );
}

/** Under the thumb: the one step that comes next, and it changes as the person goes on. */
function Bar() {
  const t = useT();
  const r = useRoom(), order = useContext(OrderCtx);
  const next = order && <button className={`btn ghost ${r.letter ? "slim" : ""}`} aria-label={t("Next")} onClick={() => order.step(1)} disabled={!order.hasNext}>{!r.letter && t("Next")}<Icon name="next" size={r.letter ? 20 : 17} /></button>;
  const no = !r.letter && !r.sent && r.decision !== "skip" && <button className="btn ghost" onClick={r.skip.open}>{t("Not for me")}</button>;
  return (
    <div className="jobbar">
      {r.sent ? <button className="btn" onClick={() => order?.onward()}>{rich(t, "Next job{icon}", { icon: <Icon name="next" size={17} /> })}</button>
        : r.asked && r.letter ? <><span className="ask-sent">{t("Have you sent the application?")}</span><button className="btn ghost" onClick={r.notYet}>{t("Not yet")}</button><button className="btn" onClick={r.mark}>{t("Yes, sent")}</button></>
          : <>{no}<button className="btn" disabled={r.busy} onClick={() => (r.letter ? r.copy(true) : r.write())}>{r.busy ? t("Writing… {secs} s", { secs: r.secs }) : r.letter ? t("Copy and open##short") : <span>{rich(t, "Write a letter{small}", { small: r.plan.counted && <small>{left(t, r.plan)}</small> })}</span>}</button>{next}</>}
    </div>
  );
}

/** The letter: every sentence about the person shows the fact it stands on. */
export function Letter() {
  const t = useT();
  const r = useRoom(), [on, setOn] = useState<number | null>(null), { letter } = r;
  if (r.busy) return <div className="doc" role="status"><div className="letter write">{[94, 82, 97, 60].map((w) => <i key={w} style={{ width: `${w}%` }} />)}</div><p className="why">{t("Taking your facts and what the job asks for. {secs} s so far, usually up to two minutes.", { secs: r.secs })}</p></div>;
  if (!letter) return (
    <div className="doc">
      <p style={{ maxWidth: "56ch" }}>{t("We’ll write it in the language of the job, only from the facts you confirmed. Under every sentence you’ll see where it comes from.")}</p>
      <div className="row only-wide"><button className="btn" onClick={r.write}>{t("Write a letter")}</button>{!r.sent && <button className="btn quiet" onClick={r.mark}>{t("I’ve already applied without it")}</button>}{r.plan.counted && <span className="muted small">{left(t, r.plan)}</span>}</div>
    </div>
  );
  const { lines } = letter;
  return (
    <div className="doc">
      {r.edit ? <textarea id="msg" aria-label={t("Letter text")} value={r.text} onChange={(e) => r.type(e.target.value)} rows={8} />
        : <div className="letter" id="msg">{lines.map((l, i) => l.facts.length
          ? <span key={i}><span role="button" tabIndex={0} className={`s ${on === i ? "on" : ""}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)}>{l.text}</span> </span> : <span key={i}>{l.text} </span>)}</div>}
      <p className="why">{r.edit ? <span className="muted">{r.saved ? t("Saved. Your version will be the one to send.") : t("Saving…")} {r.text !== r.plain && <button className="link" onClick={() => { r.type(r.plain); r.setEdit(false); }}>{t("Bring back the first version")}</button>}</span>
        : on != null && lines[on]?.facts.length ? <><b>{t("Where this comes from:")}</b> {lines[on]!.facts.join(" ")}</> : <span className="muted">{t("Touch an underlined sentence to see the fact it stands on.")}</span>}</p>
      {letter.template && <p className="why">{rich(t, "This is a simple version, written without AI.{counted} <button>Try with AI</button>", { counted: r.plan.counted && t(" It doesn’t count as one of the three free ones."), button: (c) => <button className="link" onClick={r.write}>{c}</button> })}</p>}
      <div className="row">
        <button className="btn only-wide" onClick={() => r.copy(true)}>{t("Copy and open the job")}</button>
        {!r.edit && <button className="btn ghost" onClick={() => r.setEdit(true)}>{rich(t, "{icon}Edit", { icon: <Icon name="edit" size={18} /> })}</button>}
        <button className="btn quiet only-wide" onClick={() => r.copy(false)}>{t("Only copy")}</button>
        <button className="btn quiet only-wide" onClick={r.write}>{t("Write again")}</button>
      </div>
      {!r.sent && <div className="line only-wide" style={{ borderBottom: 0, paddingBottom: 0, marginTop: 10, borderTop: "1px solid var(--line-2)" }}>
        <span><b>{r.asked ? t("Have you sent the application?") : t("When you’ve sent it, mark it")}</b><p className="muted small">{t("In a week we’ll tell you whether it’s time to follow up.")}</p></span>
        <button className={r.asked ? "btn" : "btn ghost"} onClick={r.mark}>{t("I’ve sent it")}</button></div>}
      {letter.cvLines.length > 0 && <details style={{ marginTop: 16 }}><summary><b>{t("What to move up in your CV for this job")}</b></summary><ul style={{ marginTop: 10 }}>{letter.cvLines.map((l, i) => <li key={i}>{l}</li>)}</ul></details>}
      {letter.dropped.length > 0 && <details style={{ marginTop: 10 }}><summary><b>{t("What we crossed out")}</b></summary><p className="muted small" style={{ marginTop: 8 }}>{t("These sentences didn’t stand on your facts, so they didn’t get into the text.")}</p><ul>{letter.dropped.map((l, i) => <li key={i} style={{ textDecoration: "line-through", color: "var(--ink-2)" }}>{l}</li>)}</ul></details>}
      {r.plan.counted && r.plan.left === 0 && r.plan.info && <p className="muted small" style={{ margin: "16px 0 0" }}>{rich(t, "The free letters are used up. From here it’s {from} a month. <a>What’s included</a>", { a: (c) => <Link href="/app/billing">{c}</Link> })}</p>}
    </div>
  );
}

/** Rows a phone keeps folded: what already matches needs no attention. */
export function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  return <div className={`fold ${on ? "on" : ""}`}><button className="only-phone" aria-expanded={on} onClick={() => setOn(!on)}>{label}<Icon name="down" size={18} /></button><div>{children}</div></div>;
}
