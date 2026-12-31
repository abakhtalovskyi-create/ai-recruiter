import { notFound, redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { JobDetail } from "@/components/job-detail";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ write?: string }> }) {
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) redirect("/app");
  let id: string;
  try { id = decodeURIComponent((await params).id); } catch { notFound(); }
  return <JobDetail id={id} p={p} userId={user.id} auto={(await searchParams).write === "1"} />;
}
