import { notFound, redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { JobDetail } from "@/components/job-detail";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { jobHref } from "@/lib/href";
import { rankedFor } from "@/lib/ranked";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) redirect("/app");
  let id: string;
  try { id = decodeURIComponent((await params).id); } catch { notFound(); }
  const { items, decisions } = await rankedFor(p), at = items.findIndex((x) => x.job.id === id);
  const next = [...items.slice(at + 1), ...items.slice(0, Math.max(0, at))].find((x) => !decisions.has(x.job.id));
  return <JobDetail id={id} p={p} userId={user.id} next={next ? jobHref(next.job.id) : null} />;
}
