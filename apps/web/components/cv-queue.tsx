"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Submit } from "./client";
import { msg } from "@air/core/src/i18n/t";
import { useT } from "@/components/i18n";

export interface CvLine { id: string; file: string; email: string; status: string; text: string; at: string; error: string | null }
const VIEW = { failed: msg("Failed"), wait: msg("In the queue"), all: msg("All##people") } as const;
type View = keyof typeof VIEW;
const has = (v: View, r: CvLine) => v === "all" || (v === "failed" ? r.status === "failed" : ["parsed", "processing"].includes(r.status));

export function CvFrame({ rows, manual, retryAll, children }: { rows: CvLine[]; manual: boolean; retryAll: () => Promise<void>; children: React.ReactNode }) {
  const t = useT();
  const open = useParams<{ id?: string }>().id, n = (v: View) => rows.filter((r) => has(v, r)).length;
  const [view, setView] = useState<View>(n("failed") ? "failed" : n("wait") ? "wait" : "all"), shown = rows.filter((r) => has(view, r));
  return (
    <div className={`split ${open ? "open" : ""}`}>
      <div className="pane-l">
        <div className="tools">
          {open ? <h2 className="vh1" style={{ fontSize: 27 }}>{t("CVs")}</h2> : <h1>{t("CVs")}</h1>}
          <div className="row"><div className="seg" role="group" aria-label={t("Which CVs to show")} style={{ flex: 1 }}>{(Object.keys(VIEW) as View[]).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{t(VIEW[v])} <span className="muted">{n(v)}</span></button>)}</div></div>
          {view === "failed" && n("failed") > 1 && <form action={retryAll} className="row"><Submit className="btn ghost sm">{t("Read all of them again")}</Submit></form>}
        </div>
        {manual && <p className="notice" style={{ margin: 14 }}>{t("Access to the model is not set up, so CVs are not read automatically. You can parse them by hand.")}</p>}
        <div style={{ paddingTop: 8 }}>{shown.map((r) => (
          <Link key={r.id} href={`/admin/cv/${r.id}`} prefetch={false} scroll={false} className="vac" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }} aria-current={r.id === open ? "true" : undefined}>
            <h3>{r.file}</h3><span className="muted small">{r.at}</span>
            <small style={{ gridColumn: "1/-1" }}>{r.email}. <b>{r.text}</b>{r.error && `. ${r.error.slice(0, 90)}`}</small>
          </Link>
        ))}</div>
        {!shown.length && <div className="group"><h2>{view === "failed" ? t("Everything has been read") : t("Empty")}</h2><p>{view === "failed" ? t("No CV is waiting for you.") : t("New CVs will appear here by themselves.")}</p></div>}
      </div>
      <div className="pane-r">{children}</div>
    </div>
  );
}
