import Link from "next/link";
import { plural } from "@air/core";
import { type Attention, type FeedItem, activation, attention, daily, feed, mailOn, overview, people, recentAdminLog, refundRequests, seller, sourceHealth, statusKeys } from "@air/db";
import { DaysPicture, Path } from "@/components/admin";
import { Refresh, Submit } from "@/components/client";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { offer, wfpConfig } from "@/lib/pay";
import { APP_STATUS, SOURCE, ago, dayTime, uah } from "@/lib/ui";
import { retry } from "./actions";

const ACTION: Record<string, string> = {
  reset_link: "посилання для нового пароля", block: "закрито доступ", unblock: "відкрито доступ", delete_user: "видалено людину", cv_retry: "резюме знову в черзі", cv_retry_all: "усі невдалі резюме знову в черзі",
  cv_open: "відкрито резюме", cv_by_hand: "розібрано резюме вручну", crawl_djinni: "запущено збір Djinni", enrich_djinni: "запущено збір статистики", crawl_jooble: "запущено збір Jooble", query: "змінено запит збору", refund: "повернуто гроші", close_job: "прибрано вакансію",
};
const LLM: Record<string, string> = { api: "через ключ API", cli: "через підписку Claude", none: "не налаштовано" };
const old = (d: Date | null | undefined, hours: number) => !d || Date.now() - d.getTime() > hours * 3_600_000;
/** Under 20 people a percentage lies more than it tells. */
const share = (n: number, of: number) => (of < 20 ? `${n} з ${of}` : `${Math.round((100 * n) / of)}%`);

const EVENT: Record<FeedItem["kind"], (note: string | null) => string> = {
  registered: () => "нова людина", cv: (n) => `завантажено резюме ${n}`, cv_failed: (n) => `резюме ${n} не прочиталося`, confirmed: () => "підтверджено факти", applied: (n) => `заявка: ${n}`,
  status: (n) => `стан заявки: ${(APP_STATUS[n ?? ""] ?? n ?? "").toLowerCase()}`, paid: (n) => `оплата ${n} ₴`,
};
const NEED: Record<Exclude<Attention["kind"], "stuck">, { title: string; why: (a: Attention) => string }> = {
  cv_failed: { title: "Резюме не прочиталося", why: (a) => `Людина чекає на вакансії.${a.note ? ` ${a.note.replace(/\.?$/, ".")}` : ""}` },
  declined: { title: "Оплата не пройшла", why: (a) => `${a.note} ₴. Варто написати, поки людина хоче платити.` },
  cv_slow: { title: "Резюме чекає понад 15 хвилин", why: () => "Перевір, чи працюють фонові задачі і доступ до моделі." },
};

function payState(): { state: "ok" | "warn" | "off"; text: string } {
  const o = offer();
  if (!wfpConfig()) return { state: "off", text: "WayForPay не підключено" };
  if (!seller()) return { state: "warn", text: "немає реквізитів продавця, тому продаж вимкнено" };
  return { state: "ok", text: `WayForPay, ${o.renews ? "з продовженням" : "без продовження: немає WFP_PASSWORD"}${o.paywall ? "" : ", доступ поки відкритий усім"}` };
}

export default async function Admin() {
  await requireAdmin();
  const [o, sources, keys, log, who, act, days, events, need, refunds, [badMail]] = await Promise.all([overview(sql), sourceHealth(sql), statusKeys(sql), recentAdminLog(sql, 12), people(sql), activation(sql), daily(sql), feed(sql), attention(sql), refundRequests(sql, { open: true }),
    sql<{ n: number; error: string | null }[]>`select count(*)::int as n, max(error) as error from mails where sent_at is null and attempts > 0 and created_at > now() - interval '3 days'`]);
  const w = keys.get("worker"), backup = keys.get("backup"), llm = String(w?.value.llm ?? "none"), bot = w?.value.bot === true, jooble = w?.value.jooble === true;
  const workerUp = !old(w?.at, 0.05); // three minutes: it reports every 30 seconds
  type State = "ok" | "warn" | "bad" | "off";
  const parts: { name: string; state: State; text: string }[] = [
    { name: "Фонові задачі", state: workerUp ? "ok" : "bad", text: workerUp ? "на зв’язку" : `мовчать, востаннє ${ago(w?.at)}. Без них не читаються резюме і не збираються вакансії` },
    { name: "Читання резюме", state: llm === "none" ? "warn" : "ok", text: LLM[llm]! + (llm === "none" ? ", резюме чекають на ручний розбір" : "") },
    ...sources.map((s) => (s.source === "dou" || (s.source === "jooble" && !jooble) ? { name: SOURCE[s.source] ?? s.source, state: "off" as State, text: s.source === "dou" ? "потрібна згода DOU" : "немає ключа API" }
      : { name: SOURCE[s.source] ?? s.source, state: (old(s.lastOk, 20) ? "bad" : s.failed24h ? "warn" : "ok") as State, text: `${s.open} відкритих, збір ${ago(s.lastOk)}${s.failed24h ? `, помилок за добу ${s.failed24h}: ${s.lastError?.slice(0, 90)}` : ""}` })),
    { name: "Telegram-бот", state: bot ? "ok" : "off", text: bot ? "добірка о 9:00" : "немає токена" },
    { name: "Оплата", ...payState() },
    { name: "Пошта", state: !mailOn() ? "off" : badMail?.n ? "bad" : "ok", text: !mailOn() ? "не підключено: без неї немає квитанцій і відновлення пароля" : badMail?.n ? `не пішло листів: ${badMail.n}. ${String(badMail.error ?? "").slice(0, 90)}` : "листи йдуть" },
    { name: "Резервні копії", state: !backup ? "off" : old(backup.at, 26) ? "bad" : "ok", text: backup ? `остання ${ago(backup.at)}` : "ще не було" },
  ];
  const broken = parts.filter((p) => p.state === "bad" || p.state === "warn"), stuck = need.filter((a) => a.kind === "stuck"), one = need.filter((a): a is Attention & { kind: Exclude<Attention["kind"], "stuck"> } => a.kind !== "stuck"), total = refunds.length + one.length + broken.length + (stuck.length ? 1 : 0);
  return (
    <div className="page">
      <Refresh seconds={30} />
      <div className="head"><div><h1>{total ? `${total} ${plural(total, "річ потребує", "речі потребують", "речей потребують")} уваги` : "Усе працює, термінового немає"}</h1>
        <p className="muted">За тиждень: {o.new7d} {plural(o.new7d, "нова людина", "нові людини", "нових людей")}, {o.active7d} {plural(o.active7d, "заходила", "заходили", "заходили")}. За добу {o.newJobs24h} {plural(o.newJobs24h, "нова вакансія", "нові вакансії", "нових вакансій")}.</p></div></div>

      {total > 0 && <section aria-label="Потребує уваги">
        {refunds.length > 0 && <div className="todo"><div><h3>{refunds.length} {plural(refunds.length, "людина чекає", "людини чекають", "людей чекають")} на повернення грошей</h3><p className="muted">Разом {uah(refunds.reduce((x, r) => x + r.amount, 0))}. Обіцяємо три робочі дні, найдавніший запит {ago(refunds.at(-1)!.at)}.</p></div><Link className="btn sm" href="/admin/payments">Повернути</Link></div>}
        {broken.map((p) => <div key={p.name} className="todo"><div><h3>{p.name}</h3><p className="muted">{p.text}</p></div>{p.name === "Читання резюме" ? <Link className="btn ghost sm" href="/admin/cv">До резюме</Link> : sources.some((s) => (SOURCE[s.source] ?? s.source) === p.name) ? <Link className="btn ghost sm" href="/admin/jobs">До збору</Link> : null}</div>)}
        {one.slice(0, 5).map((a) => (
          <div key={`${a.kind}${a.id}`} className="todo"><div><h3>{NEED[a.kind].title}: <Link href={`/admin/users/${a.userId}`}>{a.email}</Link></h3><p className="muted">{NEED[a.kind].why(a)} Було {ago(a.at)}.</p></div>
            <div className="row">{a.kind === "cv_failed" && <><form action={retry}><input type="hidden" name="cv" value={a.id} /><Submit className="btn sm">Прочитати ще раз</Submit></form><Link className="btn ghost sm" href={`/admin/cv/${a.id}`}>Відкрити</Link></>}
              {a.kind === "cv_slow" && <Link className="btn ghost sm" href={`/admin/cv/${a.id}`}>Відкрити</Link>}{a.kind === "declined" && <a className="btn ghost sm" href={`mailto:${a.email}`}>Написати лист</a>}</div></div>
        ))}
        {stuck.length > 0 && <div className="todo"><div><h3>{stuck.length} {plural(stuck.length, "людина не перевірила", "людини не перевірили", "людей не перевірили")} свої факти понад добу</h3>
          <p className="muted">Без цього вони не бачать вакансій, допоможе короткий лист: {stuck.slice(0, 3).map((a, i) => <span key={a.id}>{i > 0 && ", "}<Link href={`/admin/users/${a.userId}`}>{a.email}</Link></span>)}{stuck.length > 3 && ` і ще ${stuck.length - 3}`}.</p></div><Link className="btn ghost sm" href="/admin/users?view=stuck">Усі, хто застряг</Link></div>}
        {one.length > 5 && <p className="muted" style={{ marginTop: 14 }}>І ще {one.length - 5}. <Link href="/admin/users">Усі люди</Link></p>}
      </section>}

      <section className="mine" style={{ marginTop: 40 }}>
        <h2 style={{ font: "800 clamp(26px,3vw,40px)/1.05 var(--display)", letterSpacing: "-.035em" }}>{who.length ? "Де зараз кожна людина" : "Тут з’являться перші люди"}</h2>
        {who.length > 0 && <Path people={who.map((p) => ({ id: p.id, email: p.email, stage: p.stage, seen: ago(p.lastSeenAt), fresh: !old(p.createdAt, 24) }))} />}
      </section>

      <section className="part"><div className="stages">
        <div className="stat"><b>{act.of ? share(act.done, act.of) : "ще рано"}</b><br /><span className="small">підтвердили факти за добу після реєстрації, за 30 днів</span></div>
        <div className="stat"><b>{o.applications}</b><br /><span className="small">{plural(o.applications, "заявка", "заявки", "заявок")} від {o.applied} {plural(o.applied, "людини", "людей", "людей")}</span></div>
        <div className="stat"><b>{o.applications ? share(o.interviews, o.applications) : 0}</b><br /><span className="small">заявок дійшли до інтерв’ю, оферів {o.offers}</span></div>
        <div className="stat"><b>{uah(o.revenue30d)}</b><br /><span className="small">за 30 днів, платних зараз {o.paying}</span></div>
      </div></section>

      <div className="duo">
        <div><section className="part"><h2>Два тижні по днях</h2><DaysPicture days={days.map((d) => ({ ...d, label: `${Number(d.day.slice(8))}.${d.day.slice(5, 7)}` }))} /></section>
        <section className="part"><h2>Система</h2><div className="sys">{parts.map((p) => <div key={p.name} className={p.state}><i aria-hidden="true" /><span><b>{p.name}</b><p>{p.text}</p></span></div>)}</div></section></div>
        <section className="part"><h2>Щойно</h2>{events.length ? <div className="feed">{events.slice(0, 12).map((e, i) => [<span key={`a${i}`} className="muted nowrap">{ago(e.at)}</span>, <span key={`b${i}`}><Link href={`/admin/users/${e.userId}`}>{e.email}</Link>, {EVENT[e.kind](e.note)}</span>])}</div> : <p className="muted">Подій ще не було.</p>}</section>
      </div>

      {log.length > 0 && <section className="part"><details><summary><b>Журнал дій адміністраторів</b></summary><div className="feed" style={{ marginTop: 10 }}>{log.map((l, i) => [<span key={`a${i}`} className="muted nowrap">{dayTime(l.at)}</span>, <span key={`b${i}`}>{l.email ?? "видалений адмін"}, {ACTION[l.action] ?? (l.action.startsWith("gift_") ? `подаровано днів: ${l.action.slice(5)}` : l.action)}</span>])}</div></details></section>}
    </div>
  );
}
