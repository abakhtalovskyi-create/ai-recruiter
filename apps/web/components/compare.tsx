import Link from "next/link";
import { REFUND_DAYS } from "@air/db";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

const out = (href: string) => (c: React.ReactNode) => <a href={href} target="_blank" rel="noopener noreferrer">{c}</a>;

/** Three ways to pay for a search, side by side. Prices of others are from December 2026: check them again before changing anything here. */
export async function Compare({ month, promise }: { month: string; promise: boolean }) {
  const t = await getT(), bot = t("A program that applies for you"), person = t("An agency that applies for you"), us = t("Here");
  const rows: [string, string, string, React.ReactNode][] = [
    [t("Who applies"), t("A robot, as many times as you let it"), t("Somebody else in your name. One agency sends 863 applications per client on average"), t("You, five precise ones a week. Every word rests on your facts")],
    [t("What it costs"), t("About $28 to $40 a month"), t("That same agency: $1,500 a month and 10% of your first year’s pay"), t("{month} a month. The report and the jobs are free", { month })],
    [t("If there is no job"), t("You have paid for the applications"), t("Most go on working for free, few return the money"), promise ? rich(t, "We return everything you paid, if you kept the plan. <a>The rules</a>", { a: (c) => <Link href={t.to("/guarantee")}>{c}</Link> }) : t("The full amount back within {REFUND_DAYS} days of the first payment, and a new plan", { REFUND_DAYS })],
    [t("What came of it for others"), t("Reviews. We found no count of people hired"), t("Some name figures of their own"), rich(t, "Open numbers, the bad ones too. <a>Our results</a>", { a: (c) => <Link href={t.to("/results")}>{c}</Link> })],
  ];
  return (
    <>
      <table className="versus"><thead><tr><td /><th scope="col">{bot}</th><th scope="col">{person}</th><th scope="col" className="ours">{us}</th></tr></thead>
        <tbody>{rows.map(([name, a, b, c]) => <tr key={name}><th scope="row">{name}</th><td data-of={bot}>{a}</td><td data-of={person}>{b}</td><td data-of={us} className="ours">{c}</td></tr>)}</tbody></table>
      <p className="small">{rich(t, "Where this is from: <a>Ashby, 38 million applications in 2021–2024</a> (a recommended person is often a stronger one too, so not all of the difference is the recommendation); <b>Fortune, March 2026</b>; <c>a comparison of agencies, July 2026</c>; <d>prices of programs, December 2026</d>.", {
        a: out("https://www.ashbyhq.com/talent-trends-report/reports/referrals"), b: out("https://fortune.com/2026/03/25/reverse-recruiting-agency-job-search-ai-applications-cost/"),
        c: out("https://www.f1jobs.io/resources/blog/reverse-recruiting-guarantee-fine-print-qualified-interview"), d: out("https://gravity.fast/blog/jobright-alternatives/") })}</p>
    </>
  );
}
