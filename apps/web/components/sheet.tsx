"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { useT } from "@/components/i18n";

export interface SheetState { on: boolean; open: () => void; /** Runs `then` after the sheet's own step in the history is gone, so a move to another page does not leave it behind. */ close: (then?: () => void) => void }

/** Something laid over the page. The phone's Back button closes it instead of leaving the page. */
export function useSheet(): SheetState {
  const [on, setOn] = useState(false), after = useRef<(() => void) | undefined>(undefined), up = useRef(false);
  useEffect(() => {
    if (!on) return;
    const pop = () => { up.current = false; setOn(false); const f = after.current; after.current = undefined; if (f) setTimeout(f, 0); };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, [on]);
  const open = useCallback(() => { if (up.current) return; up.current = true; history.pushState({ ...history.state, sheet: 1 }, ""); setOn(true); }, []);
  const close = useCallback((then?: () => void) => { if (!up.current) { then?.(); return; } after.current = then; history.back(); }, []);
  return { on, open, close };
}

export function Sheet({ s, label, children, className = "" }: { s: SheetState; label: string; children: React.ReactNode; className?: string }) {
  return s.on ? <Panel s={s} label={label} className={className}>{children}</Panel> : null;
}
function Panel({ s, label, children, className }: { s: SheetState; label: string; children: React.ReactNode; className: string }) {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={box} className={`sheet ${className}`} aria-label={label} onCancel={(e) => { e.preventDefault(); s.close(); }} onClick={(e) => { if (e.target === box.current) s.close(); }}>
      <div><button type="button" className="btn quiet icon x" aria-label={t("Close")} onClick={() => s.close()}><Icon name="close" /></button>{children}</div>
    </dialog>
  );
}
