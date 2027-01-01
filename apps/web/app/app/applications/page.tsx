import type { Metadata } from "next";
import Link from "next/link";
import { followUp } from "@air/core";
import { listApplications } from "@air/db";
import { Board } from "@/components/board";
import { FollowUp } from "@/components/follow-up";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { day } from "@/lib/ui";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Applications") });

export default async function Applications() {
  const t = await getT();
  const user = await requireUser(), apps = await listApplications(sql, user.id), now = Date.now();
  const cards = apps.map((a) => ({ id: a.id, jobId: a.jobId, title: a.title, company: a.company, url: a.url, status: a.status, notes: a.notes ?? "", sent: day(t, a.submittedAt),
    days: Math.max(0, Math.floor((now - (a.submittedAt ?? a.statusChangedAt).getTime()) / 86_400_000)), due: ["submitted", "viewed"].includes(a.status) && !!a.remindAt && a.remindAt.getTime() <= now }));
  const due = cards.filter((c) => c.due), answered = apps.filter((a) => !["submitted", "ghosted", "withdrawn"].includes(a.status)).length;
  const ask = (c: (typeof cards)[number]) => <FollowUp key={c.id} id={c.id} url={c.url} title={c.company} note={t("{title}, {days} {days, plural, one{day} other{days}} without news", { title: c.title, days: c.days })} text={followUp(t, { title: c.title, days: c.days })} />;
  if (!apps.length) return (
    <div className="page"><div className="head"><h1>{t("Applications")}</h1></div><div className="blank"><h2>{t("Here you’ll see who answered and who is silent")}</h2><p style={{ maxWidth: "52ch" }}>{t("Open a job, copy the finished text and press “I’ve sent it” once you’ve applied. We’ll count the days from there.")}</p><Link className="btn" href="/app/jobs">{t("To the jobs")}</Link></div></div>
  );
  return (
    <div>
      <div className="head"><div><h1>{t("Applications")}</h1><p className="muted">{rich(t, "{apps} <span>Drag the cards when something changes. </span>After 21 days of silence an application closes by itself.", { apps: answered ? t("{answered} of {apps} answered.", { answered, apps: apps.length }) : t("{apps} {apps, plural, one{application} other{applications}}, no answers yet.", { apps: apps.length }), span: (c) => <span className="only-mouse">{c}</span> })}</p></div></div>
      {due.length > 0 && <section style={{ maxWidth: 1120, marginBottom: 32 }}><h2 className="part-h">{t("Time to follow up")}</h2>{due.slice(0, 2).map(ask)}{due.length > 2 && <details style={{ marginTop: 14 }}><summary>{t("{due} more", { due: due.length - 2 })}</summary>{due.slice(2).map(ask)}</details>}</section>}
      <Board cards={cards} />
    </div>
  );
}
