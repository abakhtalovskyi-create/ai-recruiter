import { RESULTS_FROM, enoughResults, results } from "@air/db";
import { Keeper } from "@/components/notices";
import { sql } from "@/lib/db";
import { getT, pageMeta } from "@/lib/i18n";
import { promised } from "@/lib/pay";
import { msg } from "@air/core/src/i18n/t";

export const generateMetadata = () => pageMeta(msg("Our results"), "/results");

/** The same counting for good and bad news. Nothing on this page is written by hand. */
export default async function Results() {
  const [t, r, promise] = await Promise.all([getT(), results(sql), promised()]), ready = enoughResults(r), done = r.found + r.late;
  const rows: [string, number][] = [[t("Began a plan"), r.started], [t("Found a job"), r.found], [t("The date came, and there was no job"), r.late], [t("Still on the way"), r.going], ...(promise || r.returned ? [[t("Got their money back under the guarantee"), r.returned] as [string, number]] : [])];
  return (
    <main className="plain wrap"><article>
      <h1>{t("How many people found a job with us")}</h1>
      <p className="lead">{t("Reviews can be chosen, numbers can’t. This page counts itself from everybody’s plans, and we don’t hide it when the numbers are bad.")}</p>
      {ready ? <>
        <table className="sheet"><tbody>{rows.map(([name, n]) => <tr key={name}><td>{name}</td><td className="r">{n}</td></tr>)}</tbody></table>
        <p>{t("Of the {done} people whose search is over, {found} found a job.", { done, found: r.found })} {r.weeks != null && t("Half of them did it within {weeks, plural, one{# week} other{# weeks}}.", { weeks: r.weeks })}</p>
      </> : <p className="notice">{t("It’s too early: fewer than {n} people have come to the end of their plan. Until then any number here would be chance, so we show none.", { n: RESULTS_FROM })}</p>}
      <h2>{t("How we count")}</h2>
      <ul><li>{t("Everybody who began a plan is counted once, also if they left halfway: when their date comes, they are among those without a job.")}</li>
        <li>{t("People mark themselves that they found a job. We don’t check it with the employer.")}</li>
        <li>{t("Our own accounts aren’t counted. Whoever deletes their account leaves the numbers too.")}</li></ul>
    </article><Keeper>{t("The cat counts those who came home.")}</Keeper></main>
  );
}
