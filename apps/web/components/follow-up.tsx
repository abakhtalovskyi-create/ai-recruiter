"use client";
import { useState, useTransition } from "react";
import { followedUpNow } from "@/app/actions";
import { useToast } from "./toast";

/** A reminder that comes with the words ready to send. */
export function FollowUp({ id, url, title, note, text }: { id: string; url: string; title: string; note: string; text: string }) {
  const [open, setOpen] = useState(false), [gone, setGone] = useState(false), [, start] = useTransition(), toast = useToast();
  if (gone) return null;
  return (
    <div className="todo">
      <div><h3>{title}</h3><p className="muted">{note}</p></div>
      {!open && <button className="btn sm" onClick={() => setOpen(true)}>Показати текст</button>}
      {open && (
        <div className="say">
          <p className="speech">{text}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(text); toast("Скопійовано, відкриваємо вакансію"); window.open(url, "_blank", "noopener"); } catch { toast("Браузер не дав скопіювати. Виділи текст вручну.", { bad: true }); } }}>Скопіювати і відкрити</button>
            <button className="btn ghost sm" onClick={() => { setGone(true); start(() => followedUpNow(id)); toast("Нагадаємо ще за тиждень"); }}>Надіслано</button>
          </div>
        </div>
      )}
    </div>
  );
}
