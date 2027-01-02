import Link from "next/link";
import { money } from "@air/core";
import { type Attention, type FeedItem, activation, attention, daily, feed, mailOn, overview, paywall, people, recentAdminLog, refundRequests, seller, sourceHealth, statusKeys } from "@air/db";
import { DaysPicture, Path } from "@/components/admin";
import { Refresh, Submit } from "@/components/client";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { payConfig } from "@/lib/pay";
import { APP_STATUS, SOURCE, ago, dayTime } from "@/lib/ui";
import { retry } from "./actions";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import type { W } from "@/lib/t";
import { getT } from "@/lib/i18n";

const ACTION: Record<string, string> = {
  reset_link: msg("link for a new password"), block: msg("access closed"), unblock: msg("access opened"), delete_user: msg("person deleted"), cv_retry: msg("CV is in the queue again"), cv_retry_all: msg("all failed CVs are in the queue again"),
  cv_open: msg("CV opened"), cv_by_hand: msg("CV parsed by hand"), crawl_djinni: msg("Djinni crawl started"), enrich_djinni: msg("reply ratings update started"), crawl_boards: msg("company pages crawl started"), crawl_feeds: msg("job sites crawl started"), crawl_jooble: msg("Jooble crawl started"), query: msg("crawl query changed"), refund: msg("money returned"), close_job: msg("job removed"),
};
const LLM: Record<string, string> = { api: msg("with an API key"), cli: msg("with a Claude subscription"), none: msg("not set up") };
const old = (d: Date | null | undefined, hours: number) => !d || Date.now() - d.getTime() > hours * 3_600_000;
/** Under 20 people a percentage lies more than it tells. */
const share = (t: W, n: number, of: number) => (of < 20 ? t("{n} of {of}", { n, of }) : `${Math.round((100 * n) / of)}%`);

const EVENT: Record<FeedItem["kind"], (t: W, note: string | null) => string> = {
  registered: (t) => t("new person"), cv: (t, n) => t("uploaded a CV {n}", { n }), cv_failed: (t, n) => t("CV {n} couldn’t be read", { n }), confirmed: (t) => t("confirmed the facts##event"), applied: (t, n) => t("application: {n}", { n }),
  status: (t, n) => t("application status: {toLowerCase}", { toLowerCase: t(APP_STATUS[n ?? ""] ?? n ?? "").toLowerCase() }), paid: (t, n) => t("payment of {n}", { n }),
};
const NEED: Record<Exclude<Attention["kind"], "stuck">, { title: string; why: (t: W, a: Attention) => string }> = {
  cv_failed: { title: msg("The CV couldn’t be read"), why: (t, a) => t("They are waiting for their jobs.{replace}", { replace: a.note ? ` ${a.note.replace(/\.?$/, ".")}` : "" }) },
  declined: { title: msg("The payment didn’t go through"), why: (t, a) => t("{note}. Worth writing while they still want to pay.", { note: a.note }) },
  cv_slow: { title: msg("A CV has been waiting for over 15 minutes"), why: (t) => t("Check that background tasks and access to the model work.") },
};

/** "$38 + 798 ₴": currencies are never added up. */
const sums = (t: W, by: Record<string, number>) => { const x = Object.entries(by).filter(([, n]) => n); return x.length ? x.map(([c, n]) => money(n, c, t.tag)).join(" + ") : "0"; };

function payState(t: W): { state: "ok" | "warn" | "off"; text: string } {
  const p = payConfig();
  if (!p.wfp && !p.paddle) return { state: "off", text: t("No payment provider is connected") };
  if (!seller()) return { state: "warn", text: t("there are no seller details, so sales are off") };
  const names = [p.wfp && `WayForPay ${p.wfp.password ? t("with renewal") : t("without renewal: no WFP_PASSWORD")}`, p.paddle && `Paddle${p.paddle.sandbox ? t(", test mode") : ""}`].filter(Boolean).join("; ");
  return { state: "ok", text: names + (paywall() ? "" : t(", access is open to everyone for now")) };
}

export default async function Admin() {
  const t = await getT();
  await requireAdmin();
  const [o, sources, keys, log, who, act, days, events, need, refunds, [badMail]] = await Promise.all([overview(sql), sourceHealth(sql), statusKeys(sql), recentAdminLog(sql, 12), people(sql), activation(sql), daily(sql), feed(sql), attention(sql), refundRequests(sql, { open: true }),
    sql<{ n: number; error: string | null }[]>`select count(*)::int as n, max(error) as error from mails where sent_at is null and attempts > 0 and created_at > now() - interval '3 days'`]);
  const w = keys.get("worker"), backup = keys.get("backup"), llm = String(w?.value.llm ?? "none"), bot = w?.value.bot === true, jooble = w?.value.jooble === true;
  const workerUp = !old(w?.at, 0.05); // three minutes: it reports every 30 seconds
  type State = "ok" | "warn" | "bad" | "off";
  const parts: { name: string; state: State; text: string }[] = [
    { name: t("Background tasks"), state: workerUp ? "ok" : "bad", text: workerUp ? t("working") : t("silent, last seen {at}. Without them CVs are not read and jobs are not collected", { at: ago(t, w?.at) }) },
    { name: t("Reading CVs"), state: llm === "none" ? "warn" : "ok", text: t(LLM[llm]!) + (llm === "none" ? t(", CVs wait to be parsed by hand") : "") },
    ...sources.map((s) => (s.source === "dou" || (s.source === "jooble" && !jooble) ? { name: SOURCE[s.source] ?? s.source, state: "off" as State, text: s.source === "dou" ? t("DOU’s consent is needed") : t("no API key") }
      : { name: t(SOURCE[s.source] ?? s.source), state: (old(s.lastOk, 20) ? "bad" : s.failed24h ? "warn" : "ok") as State, text: t("{open} open, crawled {lastOk}{lastError}", { open: s.open, lastOk: ago(t, s.lastOk), lastError: s.failed24h ? t(", errors in 24 hours {failed24h}: {lastError}", { failed24h: s.failed24h, lastError: (s.lastError ?? "").slice(0, 90) }) : "" }) })),
    { name: t("Telegram bot"), state: bot ? "ok" : "off", text: bot ? t("the list goes out at 9:00") : t("no token") },
    { name: t("Payment"), ...payState(t) },
    { name: t("Email"), state: !mailOn() ? "off" : badMail?.n ? "bad" : "ok", text: !mailOn() ? t("not connected: no receipts and no password reset without it") : badMail?.n ? t("letters not sent: {n}. {error}", { n: badMail.n, error: String(badMail.error ?? "").slice(0, 90) }) : t("letters go out") },
    { name: t("Backups"), state: !backup ? "off" : old(backup.at, 26) ? "bad" : "ok", text: backup ? t("last one {at}", { at: ago(t, backup.at) }) : t("not yet") },
  ];
  const broken = parts.filter((p) => p.state === "bad" || p.state === "warn"), stuck = need.filter((a) => a.kind === "stuck"), one = need.filter((a): a is Attention & { kind: Exclude<Attention["kind"], "stuck"> } => a.kind !== "stuck"), total = refunds.length + one.length + broken.length + (stuck.length ? 1 : 0);
  return (
    <div className="page">
      <Refresh seconds={30} />
      <div className="head"><div><h1>{total ? t("{total} {total, plural, one{thing needs} other{things need}} your attention", { total }) : t("Everything works, nothing urgent")}</h1>
        <p className="muted">{t("This week: {new7d} new {new7d, plural, one{person} other{people}}, {active7d} {active7d, plural, one{visited} other{visited}}. In 24 hours {newJobs24h} new {newJobs24h, plural, one{job} other{jobs}}.", { new7d: o.new7d, active7d: o.active7d, newJobs24h: o.newJobs24h })}</p></div></div>

      {total > 0 && <section aria-label={t("Needs attention")}>
        {refunds.length > 0 && <div className="todo"><div><h3>{t("{refunds} {refunds, plural, one{person is} other{people are}} waiting for a refund", { refunds: refunds.length })}</h3><p className="muted">{t("{amount} in all. We promise three working days, the oldest request is from {at}.", { amount: sums(t, refunds.reduce<Record<string, number>>((x, r) => ({ ...x, [r.currency]: (x[r.currency] ?? 0) + r.amount }), {})), at: ago(t, refunds.at(-1)!.at) })}</p></div><Link className="btn sm" href="/admin/payments">{t("Return the money")}</Link></div>}
        {broken.map((p) => <div key={p.name} className="todo"><div><h3>{p.name}</h3><p className="muted">{p.text}</p></div>{p.name === t("Reading CVs") ? <Link className="btn ghost sm" href="/admin/cv">{t("To CVs")}</Link> : sources.some((s) => (SOURCE[s.source] ?? s.source) === p.name) ? <Link className="btn ghost sm" href="/admin/jobs">{t("To the crawl")}</Link> : null}</div>)}
        {one.slice(0, 5).map((a) => (
          <div key={`${a.kind}${a.id}`} className="todo"><div><h3>{t(NEED[a.kind].title)}: <Link href={`/admin/users/${a.userId}`}>{a.email}</Link></h3><p className="muted">{t("{a} It was {at}.", { a: NEED[a.kind].why(t, a), at: ago(t, a.at) })}</p></div>
            <div className="row">{a.kind === "cv_failed" && <><form action={retry}><input type="hidden" name="cv" value={a.id} /><Submit className="btn sm">{t("Read again")}</Submit></form><Link className="btn ghost sm" href={`/admin/cv/${a.id}`}>{t("Open")}</Link></>}
              {a.kind === "cv_slow" && <Link className="btn ghost sm" href={`/admin/cv/${a.id}`}>{t("Open")}</Link>}{a.kind === "declined" && <a className="btn ghost sm" href={`mailto:${a.email}`}>{t("Write a letter##mail")}</a>}</div></div>
        ))}
        {stuck.length > 0 && <div className="todo"><div><h3>{t("{stuck} {stuck, plural, one{person hasn’t} other{people haven’t}} checked their facts for over a day", { stuck: stuck.length })}</h3>
          <p className="muted">{rich(t, "They don’t see jobs until they do, a short letter helps: {span}{stuck}.", { span: stuck.slice(0, 3).map((a, i) => <span key={a.id}>{i > 0 && ", "}<Link href={`/admin/users/${a.userId}`}>{a.email}</Link></span>), stuck: stuck.length > 3 && t(" and {stuck} more", { stuck: stuck.length - 3 }) })}</p></div><Link className="btn ghost sm" href="/admin/users?view=stuck">{t("Everyone who is stuck")}</Link></div>}
        {one.length > 5 && <p className="muted" style={{ marginTop: 14 }}>{rich(t, "{one} more. <a>All people</a>", { one: one.length - 5, a: (c) => <Link href="/admin/users">{c}</Link> })}</p>}
      </section>}

      <section className="mine" style={{ marginTop: 40 }}>
        <h2 style={{ font: "800 clamp(26px,3vw,40px)/1.05 var(--display)", letterSpacing: "-.035em" }}>{who.length ? t("Where everyone is right now") : t("The first people will appear here")}</h2>
        {who.length > 0 && <Path people={who.map((p) => ({ id: p.id, email: p.email, stage: p.stage, seen: ago(t, p.lastSeenAt), fresh: !old(p.createdAt, 24) }))} />}
      </section>

      <section className="part"><div className="stages">
        <div className="stat"><b>{act.of ? share(t, act.done, act.of) : t("too early")}</b><br /><span className="small">{t("confirmed the facts within a day of signing up, in 30 days")}</span></div>
        <div className="stat"><b>{o.applications}</b><br /><span className="small">{t("{applications, plural, one{application} other{applications}} from {applied} {applied, plural, one{person} other{people}}", { applications: o.applications, applied: o.applied })}</span></div>
        <div className="stat"><b>{o.applications ? share(t, o.interviews, o.applications) : 0}</b><br /><span className="small">{t("applications reached an interview, {offers} offers", { offers: o.offers })}</span></div>
        <div className="stat"><b>{sums(t, o.revenue30d)}</b><br /><span className="small">{t("in 30 days, {paying} paying now", { paying: o.paying })}</span></div>
      </div></section>

      <div className="duo">
        <div><section className="part"><h2>{t("Two weeks, day by day")}</h2><DaysPicture days={days.map((d) => ({ ...d, label: new Intl.DateTimeFormat(t.tag, { day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(`${d.day}T00:00:00Z`)) }))} /></section>
        <section className="part"><h2>{t("System")}</h2><div className="sys">{parts.map((p) => <div key={p.name} className={p.state}><i aria-hidden="true" /><span><b>{p.name}</b><p>{p.text}</p></span></div>)}</div></section></div>
        <section className="part"><h2>{t("Just now")}</h2>{events.length ? <div className="feed">{events.slice(0, 12).map((e, i) => [<span key={`a${i}`} className="muted nowrap">{ago(t, e.at)}</span>, <span key={`b${i}`}><Link href={`/admin/users/${e.userId}`}>{e.email}</Link>, {EVENT[e.kind](t, e.note)}</span>])}</div> : <p className="muted">{t("Nothing has happened yet.")}</p>}</section>
      </div>

      {log.length > 0 && <section className="part"><details><summary><b>{t("Log of admin actions")}</b></summary><div className="feed" style={{ marginTop: 10 }}>{log.map((l, i) => [<span key={`a${i}`} className="muted nowrap">{dayTime(t, l.at)}</span>, <span key={`b${i}`}>{l.email ?? t("deleted admin")}, {ACTION[l.action] ? t(ACTION[l.action]!) : (l.action.startsWith("gift_") ? t("days given: {action}", { action: l.action.slice(5) }) : l.action)}</span>])}</div></details></section>}
    </div>
  );
}
