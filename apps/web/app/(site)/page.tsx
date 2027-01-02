import Link from "next/link";
import { fieldOf, lightBy, replyLevel } from "@air/core";
import { REFUND_DAYS } from "@air/db";
import { CheckVacancy, Proof, Stairwell } from "@/components/landing";
import { Missing, Notice } from "@/components/notices";
import { Compare } from "@/components/compare";
import { Founder, Prices } from "@/components/offer";
import { Cat, Roofs, Walker } from "@/components/scene";
import { Street } from "@/components/street";
import { currentUser } from "@/lib/auth";
import { type Verdict, sampleCheck } from "@/lib/check";
import { FIELDS, type Spot, market, snowing } from "@/lib/market";
import { sql } from "@/lib/db";
import { currentJobs } from "@/lib/jobs";
import { offer, promised } from "@/lib/pay";
import { num } from "@/lib/ui";
import { rich } from "@/lib/rich";
import { cookies } from "next/headers";
import { getT, here } from "@/lib/i18n";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const t = await getT();
  const [{ deleted }, user, o, me, jar, promise] = await Promise.all([searchParams, currentUser(), offer(), here(), cookies(), promised()]);
  const m = await market(t, { chosen: jar.get("air_street")?.value, guess: me.country }), { spots, total } = m;
  // Their field: as they chose it on the street, else as their profile says.
  const said = jar.get("air_field")?.value, [own] = said === undefined && user ? await sql`select target_roles from profiles where user_id = ${user.id}` : [];
  const role = (own?.target_roles as string[] | undefined)?.[0], known1 = /^[0-7]$/.test(said ?? "") ? Number(said) : role ? fieldOf({ title: role, department: undefined }) : -1, field = known1 > 7 ? -1 : known1;
  const start = user ? "/app" : "/register", cta = user ? t("To my account") : t("Find my jobs"), active = spots.filter((s) => s.l === 3);
  // Only good examples: nobody asked us to hold a company up as a bad one.
  const fine = active.filter((s) => s.t.length < 34 && (s.by === "fresh" ? (s.d ?? 99) <= 7 : (s.a ?? 0) > 3 && s.a! < 60 && (s.p ?? 99) <= 7) && !/батальйон|бригад|бпла|fpv/i.test(`${s.t} ${s.c}`)), examples: Spot[] = [];
  // The first one is shown in full, so it must have nothing odd about it.
  let sample: Verdict | null = null;
  // Somebody in Spain learns more from a job they could take from home than from an office in another country.
  const all = new Map((await currentJobs()).map((j) => [j.id, j])), home = m.place === "world" || m.place === "UA" ? fine : [...fine.filter((s) => s.by === "fresh"), ...fine];
  const rich1 = fine.filter((s) => s.by === "replies" && all.get(s.id)?.workplace === "remote");
  for (const s of [...rich1.slice(0, 12), ...fine.slice(0, 12)]) { const v = await sampleCheck(s.id); if (v && !v.facts.some((f) => f.good === false)) { sample = v; break; } }
  for (const s of home) if (examples.length < 2 && s.id !== sample?.id && !examples.some((x) => x.g === s.g)) examples.push(s);
  const rated = [...all.values()].filter((j) => lightBy(j) === "replies").map((j) => replyLevel(j)).filter((l) => l > 0), known = rated.length, rare = rated.filter((l) => l === 1).length;
  const winter = snowing(me.country);
  return (
    <main>
      {deleted && <p className="notice ok" role="status" style={{ margin: 0, borderRadius: 0 }}>{t("All your data has been deleted.")}</p>}
      <Street {...m} names={FIELDS.map((f) => t(f))} field={field} winter={winter}>
        <h1>{rich(t, "Knock where the <em>light is on</em>", { em: (c) => <em>{c}</em> })}</h1>
        <p className="lead">{active.length ? <>{rich(t, "You send one application after another and hear nothing back. Here every window is a real job, and the light is on where it’s worth knocking: <b>{active} of {spots}</b> right now{place}.", { b: (c) => <b className="nowrap">{c}</b>, active: num(t, total.lit), spots: num(t, total.all), place: m.place === "world" ? "" : ` (${m.places.find(([c]) => c === m.place)?.[1]})` })}</> : t("You send one application after another and hear nothing back. Add your CV, and we’ll show you the jobs where the light is on.")}</p>
        <div className="row"><Link className="btn big" href={start}>{cta}</Link><a className="btn quiet" href="#check">{t("Check one job")}</a></div>
        {!user && <p className="gratis">{o.open ? t("The report, the jobs and 3 letters are free.") : t("Free, no card needed.")}</p>}
      </Street>

      <section className="porch" id="check">
        <div className="wrap two">
          <div><h2>{t("Ring the bell first")}</h2><p className="lead">{t("Got a job in mind? Paste the link, and we’ll tell you whether anyone is home, how long the queue at the door is and what looks odd. No sign-up.")}</p></div>
          <div className="us" aria-hidden="true"><Walker winter={winter} /><Cat size={50} /></div>
          <CheckVacancy examples={examples.map((s) => ({ t: s.t, c: s.c, u: s.u }))} sample={sample} guest={!user} />
        </div>
      </section>

      <section className="hall">
        <div className="wrap">
          <h2>{t("It isn’t you")}</h2>
          <div className="hall-words">
            {known > 20 && <p className="lead">{t("Some boards show how often a job gets answered. We can see it for {known} of them, and {rare} rarely reply. That is {known2}% of doors that hardly ever open, however good the letter you slide under them.", { known: num(t, known), rare: num(t, rare), known2: Math.round((rare / known) * 100) })}</p>}
            <blockquote><p>{t("61% of job seekers were left without an answer after an interview.")}</p><footer>{rich(t, "Not after a CV: after an interview. <a>Greenhouse, State of Job Hunting, 2024</a>", { a: (c) => <a href="https://www.greenhouse.com/blog/greenhouse-2024-state-of-job-hunting-report" target="_blank" rel="noopener noreferrer">{c}</a> })}</footer></blockquote>
          </div>
          <Stairwell />
        </div>
      </section>

      <section className="table">
        <div className="wrap">
          <h2>{t("Not one made-up word")}</h2>
          <p className="lead">{t("Every sentence about you stands on a line from your CV. Touch an underlined one to see where it comes from. And what isn’t there gets crossed out, even if the job begs for it.")}</p>
          <Proof />
        </div>
      </section>

      <section className="ledger">
        <div className="wrap">
          <h2>{promise ? t("Others sell applications. We answer for the job") : t("Others sell applications. We walk you to the job")}</h2>
          <p className="lead">{t("From the first question, why you need a job, to the first day at it. And a person who is recommended from inside gets to an interview in 40 cases out of 100, one who comes through the common queue in 3. So first we look for somebody who can open the door for you.")}</p>
          <Compare month={o.month} promise={promise} />
        </div>
      </section>

      <section className="keys" id="price"><div className="wrap"><h2>{t("Take your key")}</h2><Prices start={start} cta={cta} />
        {promise && <p className="lead promise">{rich(t, "With a subscription you get a date. If you keep the plan and there’s no job by then, we return everything you paid. <a>How the guarantee works</a>", { a: (c) => <Link href={t.to("/guarantee")}>{c}</Link> })}</p>}</div></section>

      <section className="board">
        <div className="wrap">
          <h2>{t("Notice board")}</h2>
          <div className="pins">
            <Missing start={start} />
            <Founder />
            <Notice q={t("Are you a recruitment agency?")}><p>{promise ? t("No. We don’t place people in jobs and take nothing from employers. Every job is open to everyone at its source. You apply yourself, and we return the money if you keep the plan and there’s no job by the date.") : t("No. We don’t place people in jobs, we don’t take money for that, and we don’t promise an offer. Every job is open to everyone at its source, and you can apply without us. The subscription is software that prepares your letters.")}</p></Notice>
            <Notice q={t("How do you know where the light is on?")}><p>{rich(t, "Where a board shows how often recruiters answer, the light is exactly that. Where it doesn’t, as on companies’ own career pages, the light means the job has just opened. Next to each window we say which one it is. <a>How exactly we count</a>", { a: (c) => <Link href={t.to("/how")}>{c}</Link> })}</p></Notice>
            <Notice q={t("Why not just ChatGPT?")}><p>{t("ChatGPT will write a letter, but it doesn’t know where anyone is home, and it easily adds experience you don’t have. Here you first see whether to knock at all, and every sentence is tied to a fact of yours.")}</p></Notice>
            <Notice q={t("Do you apply instead of me?")}><p>{t("No. We show where it’s worth it and prepare the text, and you send it. The recruiter meets a living person, and you know exactly what was sent.")}</p></Notice>
            {o.renews && <Notice q={t("Will you charge me without warning?")}><p>{t("No. The free part never asks for a card. If you take the monthly subscription, a reminder comes three days before every charge, and one tap turns it off. Three months is one payment that doesn’t renew.")}</p></Notice>}
            {o.open && <Notice q={t("And if it isn’t for me?")}><p>{rich(t, "Within {REFUND_DAYS} days of the first payment we return the full amount, no explanations needed. <a>Refund terms</a>", { REFUND_DAYS, a: (c) => <Link href={t.to("/refund")}>{c}</Link> })}</p></Notice>}
            <Notice q={t("Who will see my CV?")}><p>{rich(t, "Employers don’t see it, and we don’t sell data. The text is read by an AI model, Claude, to write out your experience. <a>Who sees what</a>", { a: (c) => <Link href={t.to("/privacy")}>{c}</Link> })}</p></Notice>
            {m.most.length > 2 && <Notice q={t("Which countries do you cover?")}><p>{t("All of them, one street for everybody. Most jobs right now are in these countries: {list}. Jobs open to the whole world are shown to everyone. You say where you may work, and the rest doesn’t get in the way.", { list: m.most.join(", ") })}</p></Notice>}
            <Notice q={t("My CV isn’t in English. Is that all right?")}><p>{t("Yes, any language will do. The letter is written in the language of the job, and every sentence still stands on a line from your CV.")}</p></Notice>
            <Notice q={t("What if I’m not a developer?")}><p>{t("It works for anyone who works at a computer: testing, design, analytics, marketing, management, support, sales. Developers have the biggest house on the street and some fields have only a small one so far, and we don’t hide that.")}</p></Notice>
          </div>
        </div>
      </section>

      <section className="dawn">
        <div className="wrap">
          <h2>{promise ? t("A job by the date, or your money back") : t("We don’t promise an offer")}</h2>
          <p className="lead">{promise ? t("You keep the plan, we keep our word. And the cat we’ll catch together somehow.") : t("We promise not to walk you to dark windows. And the cat we’ll catch together somehow.")}</p>
          <Link className="btn big" href={start}>{cta}</Link>
        </div>
        <Roofs /><div className="us" aria-hidden="true"><Walker winter={winter} /><Cat size={50} /></div>
      </section>
    </main>
  );
}
