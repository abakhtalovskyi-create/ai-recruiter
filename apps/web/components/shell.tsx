"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { Logo } from "./reply";
import { Toasts } from "./toast";

export interface NavItem { href: string; text: string; icon: IconName; badge?: number; group?: number; /** Another page that belongs to this item. */ also?: string }
export interface Found { href: string; title: string; note: string; kind: string }

const useActive = (nav: NavItem[], home: string) => {
  const path = usePathname();
  return nav.find((l) => path === l.href || path === l.also || (l.href !== home && path.startsWith(`${l.href}/`)))?.href;
};

/** The frame around the cabinet and the admin panel: menu on the left, a bar at the bottom on a phone, and search everywhere. */
export function Shell({ nav, tabs, home, label, rail: rail0, find, hint, foot, children }: {
  nav: NavItem[]; /** How many of the first items are tabs on a phone. */ tabs: number; home: string; label: string; rail: boolean;
  find: (q: string) => Promise<Found[]>; /** What the search looks for. */ hint: string; foot: React.ReactNode; children: React.ReactNode;
}) {
  const active = useActive(nav, home), path = usePathname();
  const [rail, setRail] = useState(rail0), [more, setMore] = useState(false), [menu, setMenu] = useState(false);
  useEffect(() => setMore(false), [path]);
  useEffect(() => {
    // By key position, so it works with a Ukrainian layout as well.
    const on = (e: KeyboardEvent) => { if (e.code === "KeyK" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setMenu((v) => !v); } };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  const item = (l: NavItem) => (
    <Link key={l.href} href={l.href} aria-current={l.href === active ? "page" : undefined} title={rail ? l.text : undefined}>
      <Icon name={l.icon} /><span>{l.text}</span>{l.badge ? <b className="count">{l.badge}</b> : null}
    </Link>
  );
  const groups = [...new Set(nav.map((l) => l.group ?? 0))];
  return (
    <Toasts>
      <div className={`app ${rail ? "rail" : ""}`}>
        <a className="skip" href="#main">До вмісту</a>
        <aside className="side">
          <div className="side-top">
            <Link href={home} className="brand" aria-label={`AI-рекрутер, ${label}`}><Logo /><span>AI-рекрутер</span></Link>
            <button className="btn quiet sm icon" aria-label={rail ? "Розгорнути меню" : "Згорнути меню"} onClick={() => { setRail(!rail); document.cookie = `air_rail=${rail ? 0 : 1};path=/;max-age=31536000;samesite=lax`; }}><Icon name="rail" /></button>
          </div>
          <button className="finder" onClick={() => setMenu(true)} aria-label="Пошук, Ctrl K"><Icon name="search" /><span>Пошук</span><kbd>Ctrl K</kbd></button>
          <nav aria-label={label}>{groups.map((g) => <div key={g}>{nav.filter((l) => (l.group ?? 0) === g).map(item)}</div>)}</nav>
          <div className="side-foot">{foot}</div>
        </aside>
        <header className="phone-top">
          <Link href={home} className="brand"><Logo />AI-рекрутер</Link>
          <button className="btn quiet icon" aria-label="Пошук" onClick={() => setMenu(true)}><Icon name="search" /></button>
        </header>
        <main id="main" className="main" tabIndex={-1}>{children}</main>
        <nav className="bar" aria-label={`${label}, внизу`}>
          {nav.slice(0, tabs).map(item)}
          <button aria-expanded={more} aria-current={nav.slice(tabs).some((l) => l.href === active) ? "page" : undefined} onClick={() => setMore(!more)}><Icon name="more" /><span>Ще</span></button>
        </nav>
        {more && <div className="sheet-back" onClick={() => setMore(false)}><div className="more" onClick={(e) => e.stopPropagation()}>{nav.slice(tabs).map(item)}{foot}</div></div>}
        {menu && <Command nav={nav} find={find} hint={hint} close={() => setMenu(false)} />}
      </div>
    </Toasts>
  );
}

function Command({ nav, find, hint, close }: { nav: NavItem[]; find: (q: string) => Promise<Found[]>; hint: string; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), router = useRouter();
  const [q, setQ] = useState(""), [found, setFound] = useState<Found[]>([]), [at, setAt] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); setBusy(false); return; }
    let on = true; setBusy(true);
    const t = setTimeout(async () => { try { const r = await find(q); if (on) setFound(r); } catch { /* the next key tries again */ } if (on) setBusy(false); }, 160);
    return () => { on = false; clearTimeout(t); };
  }, [q, find]);
  const rows = useMemo<Found[]>(() => [
    ...nav.filter((l) => l.text.toLowerCase().includes(q.trim().toLowerCase())).map((l) => ({ href: l.href, title: l.text, note: "", kind: "Перейти" })), ...found,
  ], [nav, q, found]);
  useEffect(() => setAt(0), [rows.length, q]);
  const go = useCallback((r?: Found) => { if (r) { router.push(r.href); close(); } }, [router, close]);
  return (
    <dialog ref={box} className="command" aria-label="Пошук" onClose={close} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div>
        <div className="command-in"><Icon name="search" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={hint} aria-label="Що шукаємо" role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={rows[at] ? `found-${at}` : undefined}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(rows.length - 1, at + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, at - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(rows[at]); }
            }} />
          <button className="btn quiet sm icon" aria-label="Закрити" onClick={close}><Icon name="close" /></button>
        </div>
        <div id="found" role="listbox" aria-label="Знайдене">
          {rows.map((r, i) => (
            <div key={`${r.kind}${r.href}`} id={`found-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => go(r)}
              ref={(el) => { if (i === at) el?.scrollIntoView({ block: "nearest" }); }}>
              <span><b>{r.title}</b>{r.note && <small>{r.note}</small>}</span><small>{r.kind}</small>
            </div>
          ))}
          {!rows.length && <p className="muted">{busy ? "Шукаємо…" : "Нічого не знайшли. Спробуй коротше слово."}</p>}
        </div>
      </div>
    </dialog>
  );
}
