import type { Metadata } from "next";
import Link from "next/link";
import { type Job, askText, companyKey, tier } from "@air/core";
import { friendsOf, listApplications, loadProfile } from "@air/db";
import { AddFriend, Asking } from "@/components/friends";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { jobHref, lookUp } from "@/lib/href";
import { getT } from "@/lib/i18n";
import { currentJobs } from "@/lib/jobs";
import { rankedFor } from "@/lib/ranked";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("My people") });

/** Who could say a word for the person, and where there is something to say it about. */
export default async function People() {
  const t = await getT(), user = await requireUser(), [p, friends, apps, jobs] = await Promise.all([loadProfile(sql, user.id), friendsOf(sql, user.id), listApplications(sql, user.id), currentJobs()]);
  const ready = !!p?.facts.some((f) => f.confirmed), { items, decisions } = ready ? await rankedFor(p!) : { items: [], decisions: new Map() };
  const sent = new Set(apps.map((a) => a.jobId)), mine = new Map<string, Job[]>(), open = new Map<string, number>(), went = new Set(apps.map((a) => companyKey(a.company))), known = new Set(friends.map((f) => companyKey(f.company)));
  const fits = items.filter((x) => tier(x.job, x.match) !== "maybe" && decisions.get(x.job.id)?.decision !== "skip" && !sent.has(x.job.id)).map((x) => x.job);
  for (const j of fits) { const k = companyKey(j.company); mine.set(k, [...(mine.get(k) ?? []), j]); }
  for (const j of jobs) { const k = companyKey(j.company); open.set(k, (open.get(k) ?? 0) + 1); }
  // Those with a job to talk about stand first, and those already asked go down.
  const rank = (f: (typeof friends)[number]) => (f.status === "new" ? 0 : f.status === "asked" ? 10 : 20) + (mine.has(companyKey(f.company)) ? 0 : open.has(companyKey(f.company)) ? 1 : 2);
  const list = [...friends].sort((a, b) => rank(a) - rank(b)), lit = friends.filter((f) => mine.has(companyKey(f.company))).length;
  const look = [...new Map(fits.filter((j) => !known.has(companyKey(j.company))).map((j) => [companyKey(j.company), j])).values()].slice(0, 6);
  return (
    <div className="page">
      <div className="head"><div><h1>{lit ? t("{lit, plural, one{# person} other{# people}} could open a door for you", { lit }) : t("Who could open the door for you?")}</h1>
        <p className="muted">{t("A person who is recommended from inside doesn’t stand in the queue. Write down people you’ve worked or studied with and where they are now, and we’ll show who works where there’s a job for you.")}</p></div></div>
      <AddFriend />
      <p className="hint" style={{ marginTop: 12 }}>{t("Only you see this list. We don’t write to anybody, and the AI model doesn’t get it.")}</p>

      {list.length > 0 && <section className="part"><h2>{t("Your people")}</h2>
        {list.map((f) => {
          const k = companyKey(f.company), jobs = mine.get(k) ?? [], n = open.get(k) ?? 0, job = jobs[0];
          return <Asking key={f.id} list id={f.id} name={`${f.name}, ${f.company}`} status={f.status} jobId={job?.id} text={askText(t, { name: f.name, from: f.from, company: f.company, job: job && { title: job.title, url: job.url } })}
            note={<p className="muted">{job ? <>{t("For you there:")} {jobs.slice(0, 3).map((j, i) => <span key={j.id}>{i > 0 && ", "}<Link href={jobHref(j.id)}>{j.title}</Link></span>)}</>
              : went.has(k) ? t("You’ve applied there already. Ask them to say a word for you.")
              : n ? t("{n, plural, one{# open job} other{# open jobs}} there, none of them close to you. Ask who to talk to.", { n }) : t("We don’t see open jobs of this company. They may still know who is hiring.")}</p>} />;
        })}</section>}

      {look.length > 0 && <section className="part"><h2>{t("Maybe you know somebody here")}</h2>
        <p className="muted">{t("These companies have a job for you. The link opens a search of people in your own LinkedIn: look for shared contacts.")}</p>
        <div className="lines">{look.map((j) => <div key={j.id} className="line"><span><b>{j.company}</b><p className="muted"><Link href={jobHref(j.id)}>{j.title}</Link></p></span><a className="btn ghost sm" href={lookUp(j.company)} target="_blank" rel="noopener noreferrer">{t("Look on LinkedIn")}</a></div>)}</div></section>}
      {!ready && <p className="notice" style={{ marginTop: 28 }}>{t("Add your CV, and we’ll show which of these companies have a job for you.")} <Link href="/app">{t("Continue")}</Link></p>}
    </div>
  );
}
