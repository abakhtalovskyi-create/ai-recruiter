import { listApplications, loadProfile } from "@air/db";
import { JobDetail } from "@/components/job-detail";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rankedFor } from "@/lib/ranked";
import { getT } from "@/lib/i18n";

/** Nothing chosen yet: on a wide screen the best new vacancy is already open. */
export default async function Jobs() {
  const t = await getT();
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return null;
  const [{ items, decisions }, apps] = await Promise.all([rankedFor(p), listApplications(sql, user.id)]), sent = new Set(apps.map((a) => a.jobId));
  const first = items.find((x) => !decisions.has(x.job.id) && !sent.has(x.job.id)) ?? items[0];
  return first ? <JobDetail preview id={first.job.id} p={p} userId={user.id} />
    : <div className="blank" style={{ marginTop: 24 }}><h2>{t("Empty so far")}</h2><p>{t("When there are jobs for your conditions, they will open here.")}</p></div>;
}
