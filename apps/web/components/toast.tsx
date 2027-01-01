"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { rich } from "@/lib/rich";
import { useT } from "./i18n";

interface Toast { id: number; text: string; undo?: () => void; bad?: boolean }
const Ctx = createContext<(text: string, o?: { undo?: () => void; bad?: boolean }) => void>(() => {});
export const useToast = () => useContext(Ctx);

/** One message at a time, with a way back. Stays while the pointer or the focus is on it. */
export function Toasts({ children }: { children: React.ReactNode }) {
  const t = useT(), [now, setT] = useState<Toast | null>(null), [hold, setHold] = useState(false), n = useRef(0);
  const show = useCallback((text: string, o: { undo?: () => void; bad?: boolean } = {}) => { setHold(false); setT({ id: ++n.current, text, ...o }); }, []);
  useEffect(() => {
    if (!now || hold) return;
    const h = setTimeout(() => setT(null), now.undo ? 8000 : 4000);
    return () => clearTimeout(h);
  }, [now, hold]);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite" onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
        {now && (
          <div key={now.id} className={`toast ${now.bad ? "bad" : ""}`}>
            <span>{now.text}</span>
            {now.undo && <button onClick={() => { now.undo!(); setT(null); }}>{rich(t, "{icon}Undo", { icon: <Icon name="undo" size={18} /> })}</button>}
            <button className="x" aria-label={t("Close")} onClick={() => setT(null)}><Icon name="close" size={16} /></button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

/** A confirmation that came back in the address after a form: said once, then removed from the address. */
export function Flash({ text, bad }: { text?: string | false; bad?: boolean }) {
  const toast = useToast();
  useEffect(() => {
    if (!text) return;
    toast(text, { bad });
    const u = new URL(location.href);
    u.searchParams.delete("done"); u.searchParams.delete("error");
    history.replaceState(history.state, "", u);
  }, [text, bad, toast]);
  return null;
}
