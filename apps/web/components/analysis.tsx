"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useGo } from "./path";
import { analyseAgain } from "@/app/app/path/actions";

/** Looks now and then whether the read is ready. */
export function Studying() {
  const { t } = useGo(), router = useRouter();
  useEffect(() => { const b = setInterval(() => { if (!document.hidden) router.refresh(); }, 6000); return () => clearInterval(b); }, [router]);
  return <p role="status" className="notice"><b>{t("Claude is comparing your experience with live jobs.")}</b> {t("It takes a few minutes. You don’t have to wait here: everything will be saved.")}</p>;
}
export function Again({ children }: { children: React.ReactNode }) {
  const { t, toast, busy, go } = useGo();
  return <button className="btn ghost sm" disabled={busy} onClick={() => go(async () => { if (!(await analyseAgain())) toast(t("It’s too early for a new read."), { bad: true }); })}>{children}</button>;
}
