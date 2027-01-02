import type { Metadata } from "next";
import Link from "next/link";
import { companyKey } from "@air/core";
import { friendsOf, listApplications, loadProfile } from "@air/db";
import { JobsFrame } from "@/components/jobs-list";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rankedFor } from "@/lib/ranked";
import { toRow } from "@/lib/rows";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Jobs") });

/** The list lives in the layout, so opening a vacancy leaves it where it was. */
export default async function JobsLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return (
    <div className="page"><div className="head"><h1>{t("Jobs")}</h1></div><div className="blank"><h2>{t("CV first")}</h2><p>{t("To show your jobs and not everything in a row, we need your CV and at least a few confirmed facts.")}</p><Link className="btn" href="/app">{t("Continue")}</Link></div></div>
  );
  const [{ items, decisions }, apps, friends] = await Promise.all([rankedFor(p), listApplications(sql, user.id), friendsOf(sql, user.id)]);
  const insider = new Map(friends.map((f) => [companyKey(f.company), f.name]));
  const sent = new Set(apps.map((a) => a.jobId));
  return <JobsFrame rows={items.map((x) => ({ ...toRow(t, x, decisions.get(x.job.id)?.decision, sent.has(x.job.id)), friend: insider.get(companyKey(x.job.company)) }))}>{children}</JobsFrame>;
}
