"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { Logo } from "./reply";
import { type SheetState, Sheet, useSheet } from "./sheet";
import { Toasts } from "./toast";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

export interface NavItem { href: string; text: string; icon: IconName; badge?: number; group?: number; /** Another page that belongs to this item. */ also?: string }
export interface Found { href: string; title: string; note: string; kind: string }

const useActive = (nav: NavItem[], home: string) => {
  const path = usePathname();
  return nav.find((l) => path === l.href || path === l.also || (l.href !== home && path.startsWith(`${l.href}/`)))?.href;
};

/** The frame around the cabinet and the admin panel: menu on the left, a bar at the bottom on a phone, and search everywhere. */
export function Shell({ nav, tabs, home, label, rail: rail0, find, hint, foot, status, chip, children }: {
  nav: NavItem[]; /** How many of the first items are tabs on a phone. */ tabs: number; home: string; label: string; rail: boolean;
  find: (q: string) => Promise<Found[]>; /** What the search looks for. */ hint: string; foot: React.ReactNode; /** What is free and what is paid right now, in the side menu and, shorter, in the phone header. */ status?: React.ReactNode; chip?: React.ReactNode; children: React.ReactNode;
}) {
  const t = useT();
  const active = useActive(nav, home), router = useRouter();
  const [rail, setRail] = useState(rail0), more = useSheet(), menu = useSheet(), { open, close, on } = menu;
  useEffect(() => {
    // By key position, so it works with a Ukrainian layout as well.
    const key = (e: KeyboardEvent) => { if (e.code === "KeyK" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (on) close(); else open(); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, close, on]);
  const item = (l: NavItem) => (
    <Link key={l.href} href={l.href} aria-current={l.href === active ? "page" : undefined} title={rail ? l.text : undefined}>
      <Icon name={l.icon} /><span>{l.text}</span>{l.badge ? <b className="count">{l.badge}</b> : null}
    </Link>
  );
  const groups = [...new Set(nav.map((l) => l.group ?? 0))];
  return (
    <Toasts>
      <div className={`app ${rail ? "rail" : ""}`}>
        <a className="skip" href="#main">{t("Skip to content")}</a>
        <aside className="side">
          <div className="side-top">
            <Link href={home} className="brand" aria-label={t("AI Recruiter, {label}", { label })}><Logo /><span>{t("AI Recruiter")}</span></Link>
            <button className="btn quiet sm icon" aria-label={rail ? t("Open the menu") : t("Close the menu")} onClick={() => { setRail(!rail); document.cookie = `air_rail=${rail ? 0 : 1};path=/;max-age=31536000;samesite=lax`; }}><Icon name="rail" /></button>
          </div>
          <button className="finder" onClick={menu.open} aria-label={t("Search, Ctrl K")}><Icon name="search" /><span>{t("Search")}</span><kbd>Ctrl K</kbd></button>
          <nav aria-label={label}>{groups.map((g) => <div key={g}>{nav.filter((l) => (l.group ?? 0) === g).map(item)}</div>)}</nav>
          <div className="side-foot">{status}{foot}</div>
        </aside>
        <header className="phone-top">
          <Link href={home} className="brand">{rich(t, "{logo}AI Recruiter", { logo: <Logo /> })}</Link>{chip}
          <button className="btn quiet icon" aria-label={t("Search")} onClick={menu.open}><Icon name="search" /></button>
        </header>
        <main id="main" className="main" tabIndex={-1}>{children}</main>
        <nav className="bar" aria-label={t("{label}, at the bottom", { label })}>
          {nav.slice(0, tabs).map(item)}
          <button aria-expanded={more.on} aria-current={nav.slice(tabs).some((l) => l.href === active) ? "page" : undefined} onClick={more.open}><Icon name="more" /><span>{t("More")}</span></button>
        </nav>
        <Sheet s={more} label={t("More")} className="more">
          {/* Leaves the menu's own step in the history behind before moving on. */}
          <div onClickCapture={(e) => { const a = (e.target as HTMLElement).closest("a"); if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); more.close(() => router.push(a.getAttribute("href")!)); } }}>{nav.slice(tabs).map(item)}{foot}</div>
        </Sheet>
        {menu.on && <Command nav={nav} find={find} hint={hint} s={menu} />}
      </div>
    </Toasts>
  );
}

function Command({ nav, find, hint, s }: { nav: NavItem[]; find: (q: string) => Promise<Found[]>; hint: string; s: SheetState }) {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null), router = useRouter(), { close } = s;
  const [q, setQ] = useState(""), [found, setFound] = useState<Found[]>([]), [at, setAt] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); setBusy(false); return; }
    let on = true; setBusy(true);
    const t = setTimeout(async () => { try { const r = await find(q); if (on) setFound(r); } catch { /* the next key tries again */ } if (on) setBusy(false); }, 160);
    return () => { on = false; clearTimeout(t); };
  }, [q, find]);
  const rows = useMemo<Found[]>(() => [
    ...(q.trim() || !matchMedia("(max-width:860px)").matches ? nav : []).filter((l) => l.text.toLowerCase().includes(q.trim().toLowerCase())).map((l) => ({ href: l.href, title: l.text, note: "", kind: t("Go to") })), ...found,
  ], [nav, q, found]);
  useEffect(() => setAt(0), [rows.length, q]);
  const go = useCallback((r?: Found) => { if (r) close(() => router.push(r.href)); }, [router, close]);
  return (
    <dialog ref={box} className="command" aria-label={t("Search")} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div>
        <div className="command-in"><Icon name="search" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={hint} aria-label={t("What are we looking for")} role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={rows[at] ? `found-${at}` : undefined}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(rows.length - 1, at + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, at - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(rows[at]); }
            }} />
          <button className="btn quiet sm icon" aria-label={t("Close")} onClick={() => close()}><Icon name="close" /></button>
        </div>
        <div id="found" role="listbox" aria-label={t("Found")}>
          {rows.map((r, i) => (
            <div key={`${r.kind}${r.href}`} id={`found-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => go(r)}
              ref={(el) => { if (i === at) el?.scrollIntoView({ block: "nearest" }); }}>
              <span><b>{r.title}</b>{r.note && <small>{r.note}</small>}</span><small>{r.kind}</small>
            </div>
          ))}
          {!rows.length && <p className="muted">{q.trim().length < 2 ? t("Start typing a job title or a company.") : busy ? t("Searching…") : t("Nothing found. Try a shorter word.")}</p>}
        </div>
      </div>
    </dialog>
  );
}
