import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount, lastAnalysis, listApplications, listCvs, listOrders, loadProfile, viewJourney } from "@air/db";
import { Submit } from "@/components/client";
import { Icon } from "@/components/icons";
import { ResetLink } from "@/components/reset-link";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { APP_STATUS, CV_STATUS, ORDER_STATUS, SENIORITY, WORKPLACE, ago, day, dayTime, fullDay } from "@/lib/ui";
import { block, gift, readAgain, removeUser } from "../../actions";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";
import { money } from "@air/core";

const DONE = { gift: msg("Access given."), blocked: msg("Access is closed, all sessions are ended."), unblocked: msg("Access is open.") };

export default async function UserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string; error?: string }> }) {
  const t = await getT();
  const me = await requireAdmin();
  const { done, error } = await searchParams;
  const u = await getAccount(sql, (await params).id);
  if (!u) notFound();
  const [read, way, p, cvs, apps, orders] = await Promise.all([lastAnalysis(sql, u.id), viewJourney(sql, u.id), loadProfile(sql, u.id), listCvs(sql, { userId: u.id }), listApplications(sql, u.id), listOrders(sql, { userId: u.id })]);
  const field = <input type="hidden" name="user" value={u.id} />;
  const ok = p?.facts.filter((f) => f.confirmed).length ?? 0, step = apps.length ? t("Applying. See whether anyone answers.") : ok ? t("The facts are confirmed. Next, write the first letter.") : p?.facts.length ? t("The CV is read, but the facts are not checked.") : cvs.length ? t("The CV hasn’t been read yet.") : t("No CV. Everything starts with it.");
  return (
    <article>
      <Flash text={error ? t("The email doesn’t match, nothing was deleted") : !!done && t(DONE[done as keyof typeof DONE])} bad={!!error} />
      <div className="act"><Link className="btn quiet sm icon only-phone" href="/admin/users" aria-label={t("To the list")}><Icon name="back" /></Link><a className="btn sm" href={`mailto:${u.email}`}>{t("Write a letter##mail")}</a><span className="sp" />{cvs[0] && <Link className="btn ghost sm" href={`/admin/cv/${cvs[0].id}`}>{t("Open the CV")}</Link>}</div>
      <h1 className="vh1">{u.email}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{t("With us since {createdAt}, last visit {lastSeenAt}{isAdmin}{blockedAt}", { createdAt: fullDay(t, u.createdAt), lastSeenAt: ago(t, u.lastSeenAt), isAdmin: u.isAdmin && t(", administrator"), blockedAt: u.blockedAt && t(", access closed {blockedAt}", { blockedAt: fullDay(t, u.blockedAt) }) })}</p>
      <section className="verdict-big" style={{ marginBottom: 0 }}><h2 style={{ margin: 0 }}>{step}</h2></section>

      {p?.facts.length ? (
        <section className="part"><h2>{t("What they’re looking for")}</h2><table className="asks"><tbody>
          <tr><td>{t("Who")}</td><td>{p.headline}{p.seniority && `, ${t(SENIORITY[p.seniority] ?? p.seniority)}`}</td></tr>
          <tr><td>{t("Job titles")}</td><td>{p.targetRoles.join(", ") || t("not stated")}</td></tr>
          <tr><td>{t("Way of working")}</td><td>{p.workplaces.map((w) => t(WORKPLACE[w] ?? w)).join(", ") || t("not stated")}</td></tr>
          <tr><td>{t("Facts")}</td><td>{t("{ok} of {facts} confirmed, {skills} skills", { ok, facts: p.facts.length, skills: p.skills.length })}</td></tr>
        </tbody></table></section>
      ) : null}
      {way && <section className="part"><h2>{t("The way to a job")}</h2><p>{t("{role}, until {due}. {counted} of {term} weeks counted{guaranteed}.", { role: way.j.role, due: fullDay(t, way.j.dueAt), counted: way.score.counted, term: way.j.termWeeks, guaranteed: way.j.guaranteed && t(", with the guarantee, {needed} needed", { needed: way.score.needed }) })}</p>
        <details><summary>{t("What they did each week")}</summary><div className="table"><table><tbody>{way.weeks.map((w) => <tr key={w.n}><td className="nowrap">{day(t, w.startsAt)}</td><td className="nowrap">{t("{sent} of {target}", { sent: w.sent, target: w.target })}</td><td>{w.note ?? t("no##step")}</td></tr>)}</tbody></table></div></details></section>}
      {read && <section className="part"><h2>{t("Personal read by Claude")}</h2><p>{read.status === "done" ? t("Ready since {at}. Only the person sees the text.", { at: dayTime(t, read.at) }) : read.status === "failed" ? t("It didn’t work out: {error}", { error: read.error ?? "" }) : t("In the queue.")}</p>
        {read.status === "failed" && <form action={readAgain}>{field}<Submit className="btn ghost sm">{t("Try again")}</Submit></form>}</section>}
      {apps.length > 0 && <section className="part table"><h2>{t("Applications")}</h2><table><tbody>{apps.map((a) => <tr key={a.id}><td>{a.title}, {a.company}</td><td className="nowrap">{day(t, a.submittedAt)}</td><td><span className="tag">{t(APP_STATUS[a.status] ?? a.status)}</span></td></tr>)}</tbody></table></section>}
      {cvs.length > 0 && <section className="part table"><h2>{t("CVs")}</h2><table><tbody>{cvs.map((c) => <tr key={c.id}><td><Link href={`/admin/cv/${c.id}`}>{c.fileName}</Link></td><td className="nowrap">{dayTime(t, c.createdAt)}</td><td><span className={`tag ${c.status === "failed" ? "bad" : ""}`}>{t(CV_STATUS[c.status] ?? c.status)}</span></td></tr>)}</tbody></table></section>}
      {orders.length > 0 && <section className="part table"><h2>{t("Payments")}</h2><table><tbody>{orders.map((o) => <tr key={o.id}><td>{fullDay(t, o.createdAt)}</td><td className="nowrap">{o.amount ? money(o.amount, o.currency, t.tag) : ""}</td><td>{o.amount ? t(ORDER_STATUS[o.status] ?? o.status) : t("gift##admin")}</td><td>{o.accessUntil && t("until {accessUntil}", { accessUntil: fullDay(t, o.accessUntil) })}</td></tr>)}</tbody></table></section>}

      <section className="part"><h2>{t("Help")}</h2><div className="lines">
        <div className="line"><span><b>{t("Give access")}</b><p className="muted">{t("It’s added to what they already have.")}</p></span><form action={gift} className="row">{field}<input id="days" name="days" type="number" min={1} max={365} defaultValue={30} required aria-label={t("How many days")} style={{ width: 86, minHeight: 40 }} /><span>{t("days")}</span><Submit className="btn ghost sm">{t("Give")}</Submit></form></div>
        {(!u.isAdmin || u.id === me.id) && <div className="line"><span><b>{t("New password")}</b><p className="muted">{t("A one-time link, good for a day.")}</p></span><ResetLink user={u.id} /></div>}
        {!u.isAdmin && <div className="line"><span><b>{u.blockedAt ? t("Access is closed") : t("Close access")}</b><p className="muted">{u.blockedAt ? t("The person can’t log in.") : t("All sessions end at once, the data stays.")}</p></span><form action={block}>{field}<input type="hidden" name="on" value={u.blockedAt ? "0" : "1"} /><Submit className="btn ghost sm">{u.blockedAt ? t("Open access") : t("Close access")}</Submit></form></div>}
      </div>
      {!u.isAdmin && (
        <details style={{ marginTop: 18 }}>
          <summary>{t("Delete the person and all their data")}</summary>
          <form action={removeUser} style={{ maxWidth: 420 }}>{field}<label htmlFor="confirm">{t("Type the person’s email to confirm")}</label><input id="confirm" name="confirm" type="text" autoComplete="off" required /><div style={{ marginTop: 12 }}><Submit className="btn danger">{t("Delete for good")}</Submit></div></form>
        </details>
      )}</section>
    </article>
  );
}
