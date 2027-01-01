"use client";
import { useState, useTransition } from "react";
import { followedUpNow } from "@/app/actions";
import { useToast } from "./toast";
import { useT } from "@/components/i18n";

/** A reminder that comes with the words ready to send. */
export function FollowUp({ id, url, title, note, text }: { id: string; url: string; title: string; note: string; text: string }) {
  const t = useT();
  const [open, setOpen] = useState(false), [gone, setGone] = useState(false), [, start] = useTransition(), toast = useToast();
  if (gone) return null;
  return (
    <div className="todo">
      <div><h3>{title}</h3><p className="muted">{note}</p></div>
      {!open && <button className="btn sm" onClick={() => setOpen(true)}>{t("Show the text")}</button>}
      {open && (
        <div className="say">
          <p className="speech">{text}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(text); toast(t("Copied, opening the job")); window.open(url, "_blank", "noopener"); } catch { toast(t("The browser didn’t let us copy. Select the text by hand."), { bad: true }); } }}>{t("Copy and open")}</button>
            <button className="btn ghost sm" onClick={() => { setGone(true); start(() => followedUpNow(id)); toast(t("We’ll remind you again in a week")); }}>{t("Sent##done")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
