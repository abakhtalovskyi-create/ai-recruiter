import type { Metadata } from "next";
import Link from "next/link";
import { listApplications, loadProfile } from "@air/db";
import { JobsFrame } from "@/components/jobs-list";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rankedFor } from "@/lib/ranked";
import { toRow } from "@/lib/rows";

export const metadata: Metadata = { title: "Вакансії" };

/** The list lives in the layout, so opening a vacancy leaves it where it was. */
export default async function JobsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return (
    <div className="page"><div className="head"><h1>Вакансії</h1></div><div className="blank"><h2>Спершу резюме</h2><p>Щоб показати твої вакансії, а не всі підряд, потрібні резюме і хоча б кілька підтверджених фактів.</p><Link className="btn" href="/app">Продовжити</Link></div></div>
  );
  const [{ items, decisions }, apps] = await Promise.all([rankedFor(p), listApplications(sql, user.id)]);
  const sent = new Set(apps.map((a) => a.jobId));
  return <JobsFrame rows={items.map((x) => toRow(x, decisions.get(x.job.id)?.decision, sent.has(x.job.id)))}>{children}</JobsFrame>;
}
