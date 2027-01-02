import { type Job, CROWD, FRESH_DAYS, GOOD_FIT, OLD_DAYS, type ReplyLevel, SILENT_DAYS, lightBy, lightText, replyLevel } from "@air/core";
import { REPLIES_FROM } from "@air/db";
import { Reach, support } from "@/components/offer";
import { ReplyMark } from "@/components/reply";
import { sql } from "@/lib/db";
import { currentJobs } from "@/lib/jobs";
import { ago, num } from "@/lib/ui";
import { Keeper } from "@/components/notices";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("How we know where the light is on"), "/how");
const LEVELS: ReplyLevel[] = [3, 2, 1, 0];
/** What stands behind each light: on boards that show replies, and on pages that only show a date. */
const REPLIES: Record<ReplyLevel, string> = { 3: msg("High and Very high"), 2: msg("Medium"), 1: msg("Low and Very low"), 0: msg("no rating on the page") };
const AGE: Record<ReplyLevel, string> = { 3: msg("up to {a} days ago"), 2: msg("{a} to {b} days ago"), 1: msg("earlier, or they collect CVs for later"), 0: msg("no date on the page") };

export default async function How() {
  const t = await getT(), [jobs, [seen]] = await Promise.all([currentJobs(), sql<{ at: Date | null }[]>`select max(last_seen_at) as at from jobs where closed_at is null`]);
  const table = (list: Job[], by: "replies" | "fresh", head: string, from: (l: ReplyLevel) => string) => list.length > 0 && (
    <table className="sheet"><thead><tr><th>{t("What we write")}</th><th>{head}</th><th className="r">{t("Jobs##n")}</th></tr></thead><tbody>{LEVELS.map((l) => (
      <tr key={l}><td><ReplyMark level={l} by={by} label={false} /> {lightText(t, l, by)}</td><td>{from(l)}</td><td className="r">{num(t, list.filter((j) => replyLevel(j) === l).length)}</td></tr>))}</tbody></table>
  );
  const replies = jobs.filter((j) => lightBy(j) === "replies"), fresh = jobs.filter((j) => lightBy(j) === "fresh"), boards = new Set(fresh.map((j) => j.company)).size;
  return (
    <main className="plain wrap"><article>
      <h1>{t("How we know where the light is on")}</h1>
      <p className="lead">{t("We don’t guess. We gather in one place what the boards themselves publish, and compare.")}</p>
      {jobs.length > 0 && <p>{t("Right now we are comparing {all, plural, one{# open job} other{# open jobs}} for people who work at a computer, in {n, plural, one{# company} other{# companies}} with their own career pages, on Djinni and on sites with remote jobs.", { all: jobs.length, n: boards })}</p>}
      {replies.length > 0 && <><h2>{t("Where the board shows replies")}</h2><p>{t("Djinni marks how often a recruiter answers applications. Nobody else shows it, so here the light is exactly their mark.")}</p>{table(replies, "replies", t("What Djinni says"), (l) => t(REPLIES[l]))}</>}
      {fresh.length > 0 && <><h2>{t("Where it shows only a date")}</h2><p>{t("Companies’ own career pages on Greenhouse, Lever and Ashby don’t say how often they answer, and neither do the sites with remote jobs: Himalayas, Remote OK and Jobicy. They do say when the job was opened. People are picked in the first weeks, so a fresh job is a lit window, and one that has been hanging for months is a dark one.")}</p>{table(fresh, "fresh", t("When it was opened"), (l) => t(AGE[l], { a: l === 2 ? FRESH_DAYS + 1 : FRESH_DAYS, b: OLD_DAYS }))}</>}
      {seen?.at && <p className="muted small">{t("Last update {at}.", { at: ago(t, seen.at) })}</p>}
      <h2>{t("When we update")}</h2><p>{t("The list of jobs several times a day, pages with reply ratings about once a day. Next to each verdict you can see when we last looked.")}</p>
      <h2>{t("When we tell you to apply")}</h2><p>{t("Your CV fits at {GOOD_FIT} of 100 or more, the light is on, and no more than {CROWD} applications came in 30 days, where the board counts them.", { GOOD_FIT, CROWD })}</p>
      <h2>{t("When we warn that a job may be dead")}</h2><p>{t("It has been up for over {OLD_DAYS} days, the recruiter has been silent for over {SILENT_DAYS}, it was reposted, or the text looks like collecting CVs for later. We always write the reason next to it.", { OLD_DAYS, SILENT_DAYS })}</p>
      <h2>{t("What this doesn’t mean")}</h2><p>{t("An active recruiter may not answer you, and one who rarely answers still may. The number of applications is everyone in 30 days, some may have been looked at already. Djinni doesn’t explain in public how it sets its rating, so we don’t make up percentages.")}</p>
      <h2>{t("How a company answers our own people")}</h2><p>{t("When {n} or more of our people have applied to one company, its jobs also say how many of them got an answer. We count only applications at least three weeks old, and only from people who mark answers in their tracker. Nobody’s name or exact application is shown.", { n: REPLIES_FROM })}</p>
      <h2>{t("Can a place in the list be bought?")}</h2><p>{t("No. Employers don’t pay us. The order depends only on how you fit, on the light and on the queue.")}</p>
      {support().any && <><h2>{t("Found a mistake?")}</h2><p>{rich(t, "Write to us: {reach}. We answer employers too.", { reach: <Reach /> })}</p></>}
    </article><Keeper>{t("We count the windows every day. The cat checks.")}</Keeper></main>
  );
}
