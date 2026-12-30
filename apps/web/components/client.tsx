"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that shows work in progress and can't be pressed twice. */
export function Submit({ children, busy, className = "btn", ...rest }: { children: React.ReactNode; busy?: string; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} aria-disabled={pending} disabled={pending} {...rest}>{pending ? busy ?? "Зачекай…" : children}</button>;
}

export function NavLinks({ links, label }: { links: { href: string; text: string; badge?: number }[]; label: string }) {
  const path = usePathname(), ref = useRef<HTMLElement>(null);
  // The longest matching link is the current one, so "/app" isn't lit on "/app/jobs".
  const active = links.map((l) => l.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
  // On a phone the bar scrolls: bring the current tab into view.
  useEffect(() => {
    const nav = ref.current, on = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && on) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.clientWidth) / 2;
  }, [active]);
  return (
    <nav ref={ref} className="tabs" aria-label={label}>
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.href === active ? "page" : undefined}>
          {l.text}{l.badge ? <span className="badge">{l.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Copies the text of a field, with the person's own edits. */
export function CopyField({ target, children }: { target: string; children: React.ReactNode }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn" onClick={async () => {
      const el = document.getElementById(target) as HTMLTextAreaElement | null;
      if (!el) return;
      try { await navigator.clipboard.writeText(el.value); } catch { el.select(); document.execCommand("copy"); }
      setDone(true); setTimeout(() => setDone(false), 2000);
    }}><span aria-live="polite">{done ? "Скопійовано" : children}</span></button>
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

/** Ticks or clears every checkbox of one name inside the same form. */
export function CheckAll({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <button type="button" className="link" onClick={(e) => {
      const boxes = [...(e.currentTarget.form?.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`) ?? [])];
      const on = boxes.some((b) => !b.checked);
      for (const b of boxes) b.checked = on;
    }}>{children}</button>
  );
}
