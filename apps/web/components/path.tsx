"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { BY_WEEKS, HOURS, MATTERS, type Need, OPEN_TO, WHY_NOW } from "@air/core/src/path/need";
import { claimNow, foundNow, goNow, notFoundNow, pauseNow, promiseNow, saveNeedNow, stepNow } from "@/app/app/path/actions";
import { Sheet, useSheet } from "./sheet";
import { useToast } from "./toast";
import { useT } from "./i18n";

/** The first talk. Questions a good recruiter asks before looking at the CV. */
export function Talk({ v, after }: { v?: Need; after?: () => void }) {
  const t = useT(), [busy, setBusy] = useState(false), [error, setError] = useState(""), toast = useToast();
  const pills = (name: string, all: [string, string][], on: string[], type: "radio" | "checkbox" = "radio") => <div className="pills">{all.map(([k, text]) => <label key={k}><input type={type} name={name} value={k} defaultChecked={on.includes(k)} /><span>{text}</span></label>)}</div>;
  const words = (o: Record<string, string>): [string, string][] => Object.entries(o).map(([k, s]) => [k, t(s)]);
  return (
    <form className="talk" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      const r = await saveNeedNow(new FormData(e.currentTarget)).catch(() => ({ error: t("We couldn’t save it. Check your internet connection.") }));
      setBusy(false);
      if (r.error) setError(r.error); else { if (v) toast(t("Saved, the advice is counted anew")); after?.(); }
    }}>
      <fieldset><legend>{t("Why are you looking now?")}</legend>{pills("why", words(WHY_NOW), v ? [v.why] : [])}</fieldset>
      <fieldset><legend>{t("By when do you need the job?")}</legend>{pills("by", BY_WEEKS.map((n) => [String(n), n === 0 ? t("No hurry") : n === 4 ? t("In a month") : n === 12 ? t("In three months") : t("In half a year")]), [String(v?.by ?? 12)])}</fieldset>
      <fieldset><legend>{t("How many hours a week can you give to the search?")}</legend>{pills("hours", HOURS.map((n) => [String(n), t("{n, plural, one{# hour} other{# hours}}", { n })]), [String(v?.hours ?? 6)])}</fieldset>
      <fieldset><legend>{t("Would you change your occupation?")}</legend>{pills("open", words(OPEN_TO), [v?.open ?? "near"])}</fieldset>
      <fieldset><legend>{t("What matters most in the new place? Up to three")}</legend>{pills("matters", words(MATTERS), v?.matters ?? [], "checkbox")}</fieldset>
      <label htmlFor="never">{t("What must not happen again?")}</label>
      <textarea id="never" name="never" rows={2} maxLength={300} defaultValue={v?.never} placeholder={t("For example: calls at night, a manager who decides everything")} />
      <p className="hint">{t("You can leave it empty. We’ll remind you of it before you accept an offer.")}</p>
      <p className="hint">{t("The AI model Claude reads these answers together with your confirmed facts to give advice. Leave out health, family and other people’s names.")}</p>
      {error && <p className="notice error" role="alert" style={{ marginTop: 16 }}>{error}</p>}
      <button className="btn" disabled={busy} style={{ marginTop: 22 }}>{busy ? t("Saving…") : v ? t("Save") : t("Show me the way")}</button>
    </form>
  );
}
export function TalkAgain({ v }: { v: Need }) {
  const t = useT(), [on, set] = useState(false);
  return on ? <Talk v={v} after={() => set(false)} /> : <button className="btn ghost sm" onClick={() => set(true)}>{t("Change the answers")}</button>;
}

/** Does something on the server once, and says what came of it. */
export function useGo() {
  const t = useT(), toast = useToast(), [busy, start] = useTransition();
  return { t, toast, busy, go: (f: () => Promise<void>) => start(async () => { try { await f(); } catch { toast(t("We couldn’t save it. Check your internet connection."), { bad: true }); } }) };
}

export function Keep({ children }: { children: React.ReactNode }) {
  const { toast, busy, go } = useGo();
  return <button className="btn" disabled={busy} onClick={() => go(async () => { const r = await goNow("keep"); if (r.error) toast(r.error, { bad: true }); })}>{children}</button>;
}
/** Another direction: beside one’s own, or instead of it. Instead means a new date, so it is asked once more. */
export function Turn({ role, going }: { role: string; /** A plan is already under way. */ going: boolean }) {
  const { t, toast, busy, go } = useGo(), s = useSheet();
  const act = (how: "add" | "switch") => go(async () => { const r = await goNow(how, role); if (r.error) toast(r.error, { bad: true }); else toast(how === "add" ? t("Added. The jobs are already recounted") : t("The direction is changed, the plan is new")); });
  return (
    <div className="row"><button className="btn ghost sm" disabled={busy} onClick={() => act("add")}>{t("Look here too")}</button><button className="btn quiet sm" disabled={busy} onClick={s.open}>{t("Move here entirely")}</button>
      <Sheet s={s} label={t("Move here entirely")}><h2>{t("Move to {role}?", { role })}</h2>
        <ul><li>{t("The search will be only for {role}.", { role })}</li><li>{t("We’ll set the level one step lower and remove the minimum pay: that’s how a new occupation begins. You can change both in your profile.")}</li>{going && <li>{t("The plan and the date will be counted from today.")}</li>}</ul>
        <button className="btn big" onClick={() => s.close(() => act("switch"))}>{t("Move")}</button><button className="link center" onClick={() => s.close()}>{t("Not now")}</button></Sheet></div>
  );
}

/** The step of the week is done when the person can say in a line what they did. */
export function StepDone({ n, ask, note }: { n: number; ask: string; note: string | null }) {
  const { t, toast, busy, go } = useGo(), [open, set] = useState(false), [text, setText] = useState(note ?? "");
  if (note && !open) return <div className="step-done"><p className="speech">{note}</p><button className="link small" onClick={() => set(true)}>{t("Correct")}</button></div>;
  return (
    <form className="step-note" onSubmit={(e) => { e.preventDefault(); go(async () => { if (await stepNow(n, text)) { set(false); toast(t("Done. The step is counted")); } else toast(t("Write a few words about what you did"), { bad: true }); }); }}>
      <label htmlFor="step-note">{ask}</label><textarea id="step-note" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} required minLength={3} />
      <button className="btn sm" disabled={busy}>{busy ? t("Saving…") : t("I did it")}</button>
    </form>
  );
}

export function Found({ never }: { never?: string }) {
  const { t, busy, go } = useGo(), s = useSheet();
  return <><button className="btn sm" onClick={s.open}>{t("I found a job")}</button>
    <Sheet s={s} label={t("I found a job")}><h2>{t("Is the offer accepted?")}</h2><p>{t("A word on the phone isn’t an offer yet. Before you stop looking, have it in writing: the pay, the start date, the form of contract.")}</p>
      {never && <p className="notice">{t("You asked us to remind you what must not happen again: “{never}”. Have you checked?", { never })}</p>}
      <button className="btn big" disabled={busy} onClick={() => s.close(() => go(async () => { await foundNow(); }))}>{t("Yes, I have a job")}</button><button className="link center" onClick={() => s.close()}>{t("Not yet")}</button></Sheet></>;
}
export function StillLooking() {
  const { t, toast, busy, go } = useGo();
  return <button className="btn ghost sm" disabled={busy} onClick={() => go(async () => { if (!(await notFoundNow())) toast(t("The date has passed. Begin a new plan"), { bad: true }); })}>{t("It fell through, I’m still looking")}</button>;
}
export function Pause({ on, left }: { on: boolean; left: number }) {
  const { t, toast, busy, go } = useGo();
  return <button className="btn ghost sm" disabled={busy} onClick={() => go(async () => { if (await pauseNow(!on)) toast(on ? t("Going on. The date has moved by the days on pause") : t("Paused. The date will move too"), on ? {} : { undo: () => go(async () => { await pauseNow(false); }) }); })}>{on ? t("Go on") : t("Pause, {left, plural, one{# day} other{# days}} left", { left })}</button>;
}

/** Agreeing to the money-back rules. Nothing is pressed for the person, and the rules are one tap away. */
export function TakePromise({ rules }: { rules: string }) {
  const { t, toast, busy, go } = useGo(), [yes, set] = useState(false);
  return <><label className="inline"><input type="checkbox" checked={yes} onChange={(e) => set(e.target.checked)} /><span>{t("I’ve read what a counted week is and when the money is returned.")} <Link href={rules} target="_blank">{t("All the rules")}</Link></span></label>
    <button className="btn" disabled={busy || !yes} onClick={() => go(async () => { const no = await promiseNow(); if (no) toast(t("We can’t give the guarantee right now. Refresh the page to see why."), { bad: true }); else toast(t("The guarantee works from today")); })}>{t("Begin with the guarantee")}</button></>;
}
export function Claim({ sum }: { sum: string }) {
  const { t, toast, busy, go } = useGo();
  return <button className="btn big" disabled={busy} onClick={() => go(async () => { const r = await claimNow(); if (r !== "ok") toast(t("We couldn’t send the request. Write to us, we’ll sort it out."), { bad: true }); })}>{t("Return {sum}", { sum })}</button>;
}
