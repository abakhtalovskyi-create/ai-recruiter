"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { useT } from "@/components/i18n";

/** Submit button that shows work in progress and can't be pressed twice. */
export function Submit({ children, busy, className = "btn", ...rest }: { children: React.ReactNode; busy?: string; className?: string; name?: string; value?: string }) {
  const t = useT();
  const { pending } = useFormStatus();
  return <button type="submit" className={className} aria-disabled={pending} disabled={pending} {...rest}>{pending ? busy ?? t("Wait a moment…") : children}</button>;
}

/** Copies the text of a field, with the person's own edits. */
export function CopyField({ target, children }: { target: string; children: React.ReactNode }) {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn" onClick={async () => {
      const el = document.getElementById(target) as HTMLTextAreaElement | null;
      if (!el) return;
      try { await navigator.clipboard.writeText(el.value); } catch { el.select(); document.execCommand("copy"); }
      setDone(true); setTimeout(() => setDone(false), 2000);
    }}><span aria-live="polite">{done ? t("Copied") : children}</span></button>
  );
}

/** Re-reads the page every few seconds while something runs in the background. */
export function Refresh({ seconds = 4 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

/** Hands the browser over to the payment page. */
export function AutoSubmitForm({ action, children }: { action: string; children: React.ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { ref.current?.submit(); }, []);
  return <form ref={ref} method="post" action={action} acceptCharset="utf-8">{children}</form>;
}
