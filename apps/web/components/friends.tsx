"use client";
import { useState } from "react";
import { KNOWN_FROM, type KnownFrom } from "@air/core/src/path/people";
import { addFriendNow, askedNow, removeFriendNow } from "@/app/app/people/actions";
import { useGo } from "./path";

/** One acquaintance and the company. On a job's own page the company is already known. */
export function AddFriend({ company, more }: { company?: string; /** Somebody is on the list already. */ more?: boolean }) {
  const { t, toast, busy, go } = useGo(), [open, setOpen] = useState(!company), [error, setError] = useState("");
  if (!open) return <button className="btn ghost sm" onClick={() => setOpen(true)}>{more ? t("Add one more person") : t("Yes, I do")}</button>;
  return (
    <form className="friend-new" onSubmit={(e) => {
      e.preventDefault(); setError("");
      const form = e.currentTarget, d = new FormData(form), s = (k: string) => String(d.get(k) ?? "");
      go(async () => { const r = await addFriendNow({ name: s("name"), company: company ?? s("company"), from: s("from") }); if (r.error) { setError(r.error); return; } form.reset(); if (company) setOpen(false); else form.querySelector("input")?.focus(); toast(t("Added")); });
    }}>
      <div><label htmlFor="f-name">{t("Name")}</label><input id="f-name" name="name" maxLength={80} required autoComplete="off" placeholder={t("A first name is enough")} /></div>
      {!company && <div><label htmlFor="f-company">{t("Where they work now")}</label><input id="f-company" name="company" maxLength={120} required autoComplete="off" /></div>}
      <div><label htmlFor="f-from">{t("How you know each other")}</label><select id="f-from" name="from" defaultValue="worked">{Object.entries(KNOWN_FROM).map(([k, s]) => <option key={k} value={k as KnownFrom}>{t(s)}</option>)}</select></div>
      <button className="btn" disabled={busy}>{t("Add")}</button>
      {error && <p className="notice error" role="alert">{error}</p>}
    </form>
  );
}

/** The words for one person, and what came of them. */
export function Asking({ id, name, note, status, text, jobId, list }: { id: string; name: string; note: React.ReactNode; status: "new" | "asked" | "helped" | "no"; text: string; jobId?: string; /** In the list a person can be removed. */ list?: boolean }) {
  const { t, toast, busy, go } = useGo(), [open, setOpen] = useState(false);
  const set = (s: "new" | "asked" | "helped" | "no", said: string) => go(async () => { await askedNow(id, s, jobId); setOpen(false); toast(said, s === "new" ? {} : { undo: () => { void askedNow(id, status); } }); });
  return (
    <div className="todo">
      <div><h3>{name}</h3>{note}</div>
      <div className="row">
        {status === "new" ? !open && <button className="btn sm" onClick={() => setOpen(true)}>{t("Show the text")}</button>
          : status === "asked" ? <><button className="btn ghost sm" disabled={busy} onClick={() => set("helped", t("Good. Thank them, whatever comes of it"))}>{t("They helped")}</button><button className="btn quiet sm" disabled={busy} onClick={() => set("no", t("Noted. It happens"))}>{t("It didn’t work out")}</button></>
            : <><span className="tag">{status === "helped" ? t("They helped") : t("It didn’t work out")}</span><button className="btn quiet sm" disabled={busy} onClick={() => set("new", t("You can write again"))}>{t("Ask again")}</button></>}
        {list && <button className="btn quiet sm" disabled={busy} aria-label={t("Remove {name}", { name })} onClick={() => go(async () => { await removeFriendNow(id); toast(t("Removed")); })}>{t("Remove")}</button>}
      </div>
      {open && status === "new" && (
        <div className="say"><p className="speech">{text}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(text); toast(t("Text copied")); } catch { toast(t("The browser didn’t let us copy. Select the text by hand."), { bad: true }); } }}>{t("Copy")}</button>
            <button className="btn ghost sm" disabled={busy} onClick={() => set("asked", t("Marked. When they answer, tell us what came of it"))}>{t("I’ve written to them")}</button>
          </div></div>
      )}
    </div>
  );
}
