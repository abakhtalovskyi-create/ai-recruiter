import type { Metadata } from "next";
import Link from "next/link";
import { type Blocker, type ReplyLevel, replyLevel, type CvExtraction, blockerKind, diagnose, levelView, match, plural, skillName, whatIfs, yearsText } from "@air/core";
import { listApplications, loadProfile } from "@air/db";
import { Market } from "@/components/pictures";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { currentJobs } from "@/lib/jobs";
import { rankedFor } from "@/lib/ranked";
import { toRow } from "@/lib/rows";
import { SENIORITY, num } from "@/lib/ui";

export const metadata: Metadata = { title: "Звіт" };
const WHY: Record<Blocker, string> = { format: "інший формат", level: "інший рівень", english: "вища англійська", country: "інша країна", salary: "мала зарплата", role: "інша посада" };
const ORDER: Blocker[] = ["english", "format", "level", "salary", "country", "role"];
const money = (y: number) => `$${num(Math.round(y / 12))}`;

export default async function Report() {
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return <div className="page"><div className="head"><h1>Звіт</h1></div><div className="blank"><h2>Спершу резюме</h2><p>Звіт порівнює тебе з усіма відкритими вакансіями. Для цього потрібні резюме і хоча б кілька підтверджених фактів.</p><Link className="btn" href="/app">Продовжити</Link></div></div>;
  const jobs = await currentJobs();
  if (!jobs.length) return <div className="page"><div className="head"><h1>Звіт</h1></div><div className="blank"><h2>Ще збираємо вакансії</h2><p>Порівнювати поки ні з чим. Зазирни за кілька годин.</p></div></div>;

  const now = new Date(), mine = confirmedOnly(p), d = diagnose(mine, jobs, { now, strongAt: 65 });
  const [{ items, decisions }, apps, [x]] = await Promise.all([rankedFor(p), listApplications(sql, user.id), sql<{ extraction: CvExtraction | null }[]>`select extraction from cv_uploads where user_id = ${user.id} and extraction is not null order by created_at desc limit 1`]);
  // The same count as on the first page and in the list: without what is sent and what the person hid.
  const sent = new Set(apps.map((a) => a.jobId)), rows = items.filter((i) => decisions.get(i.job.id)?.decision !== "skip" && !sent.has(i.job.id)).map((i) => toRow(i)), start = rows.filter((r) => r.tier === "start"), fits = rows.filter((r) => r.tier !== "maybe").length, partly = rows.length - fits;
  const fit = new Set(rows.map((r) => r.id)), done: string[] = [], why = new Map<Blocker, string[]>(), level: Record<string, ReplyLevel> = {};
  for (const j of jobs) {
    if (fit.has(j.id)) { level[j.id] = replyLevel(j); continue; }
    const m = match(mine, j);
    if (m.eligible) { done.push(j.id); continue; }
    const kinds = m.blockers.map(blockerKind), k = [...ORDER].reverse().find((o) => kinds.includes(o))!;
    why.set(k, [...(why.get(k) ?? []), j.id]);
  }
  const ifs = whatIfs(mine, jobs, now).map((w) => ({ label: w.label, ids: w.jobs })).filter((w) => w.ids.length);
  for (const j of jobs) if (ifs.some((w) => w.ids.includes(j.id))) level[j.id] = replyLevel(j);
  const lv = levelView(mine, jobs, now), questions = x?.extraction?.gaps_to_ask ?? [], maxGap = Math.max(1, ...d.topGaps.map((g) => g.jobs));
  const plan = [
    start.length ? { t: `Подайся на ${Math.min(5, start.length)} з ${start.length}, де відповідають`, n: "По одній на день, з текстом під кожну.", href: "/app/jobs", b: "До списку" } : { t: "Подайся на 5 вакансій із найкращим збігом", n: "Там, де ти підходиш, відповідають рідше або черга довга. Почни з найбільшого збігу.", href: "/app/jobs", b: "До списку" },
    d.proveNext[0] && { t: `Додай приклад для ${skillName(d.proveNext[0].skill)}`, n: `Цю навичку просять у ${d.proveNext[0].jobs} ${plural(d.proveNext[0].jobs, "вакансії", "вакансіях", "вакансіях")}, а в резюме вона лише в переліку.`, href: "/app/profile#facts", b: "Додати факт" },
    questions[0] && { t: "Дай відповідь на запитання до резюме", n: questions[0], href: "/app/profile#facts", b: "Уточнити" },
  ].filter((s) => !!s);
  return (
    <div className="page">
      <Market title={fits ? `${fits} ${plural(fits, "вакансія тобі підходить", "вакансії тобі підходять", "вакансій тобі підходять")}${partly ? `, ще ${partly} частково` : ""}` : partly ? `Точного збігу немає, ${partly} ${plural(partly, "вакансія підходить", "вакансії підходять", "вакансій підходять")} частково` : "За цими умовами не проходить жодна вакансія"}
        d={{ other: why.get("role")?.length ?? 0, level, ifs, groups: [{ key: "fit", name: "підходять", ids: [...fit] }, { key: "done", name: "подано або відсіяно", ids: done }, ...ORDER.filter((k) => k !== "role").map((k) => ({ key: k, name: WHY[k], ids: why.get(k) ?? [] }))] }} />

      <section className="part"><h2>План на тиждень</h2><div className="lines">{plan.map((s) => <div key={s.t} className="line"><span><b>{s.t}</b><p className="muted">{s.n}</p></span><Link className="btn ghost sm" href={s.href}>{s.b}</Link></div>)}</div></section>

      {d.topGaps.length > 0 && (
        <section className="part"><h2>Чого найчастіше бракує</h2><p className="muted">Серед вакансій, які тобі підходять. Якщо щось із цього є в досвіді, додай факт, і збіг зросте.</p>
          {d.topGaps.map((g) => <div key={g.skill} className="gap-row"><b>{skillName(g.skill)}</b><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(60, Math.ceil(g.jobs / Math.ceil(maxGap / 60))) }, (_, i) => <i key={i} />)}</span><span className="muted">{g.jobs} {plural(g.jobs, "вакансія", "вакансії", "вакансій")}</span></div>)}
        </section>
      )}

      {lv.byLevel.length > 1 && (
        <section className="part"><h2>Твій рівень на ринку</h2>
          <p className="muted">{lv.stretch ? `За роками ти вже проходиш на ${SENIORITY[lv.stretch.level]}: зазвичай там просять від ${lv.stretch.medianYears}. Покажи в резюме рішення, які були твоїми.` : lv.level && lv.years != null ? `У резюме ти читаєшся як ${SENIORITY[lv.level]}, ${yearsText(lv.years)} досвіду.` : "Скільки вакансій твоїх посад є на кожному рівні."}</p>
          <div className="levels">{lv.byLevel.map((l) => <div key={l.level} className={l.level === lv.level ? "me" : ""}><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(l.jobs, 90) }, (_, i) => <i key={i} />)}</span><b>{SENIORITY[l.level]}{l.level === lv.level && ", це ти"}</b><br /><span className="muted small">{l.jobs}{l.medianYears != null && `, зазвичай від ${l.medianYears} р.`}</span></div>)}</div>
        </section>
      )}

      {(d.salary || d.competition) && (
        <section className="part"><h2>Гроші й черга</h2><div className="lines">
          {d.salary && <div className="line"><span><b>{money(d.salary.p25)} – {money(d.salary.p75)} на місяць</b><p className="muted">Половина вакансій, які вказали зарплату, у цих межах. Середина {money(d.salary.median)}, порахували за {d.salary.sample} {plural(d.salary.sample, "вакансією", "вакансіями", "вакансіями")}.</p></span></div>}
          {d.competition && <div className="line"><span><b>{d.competition.medianApplications30d} {plural(d.competition.medianApplications30d, "відгук", "відгуки", "відгуків")} на типову вакансію</b><p className="muted">За 30 днів, серед тих, що тобі підходять. Масова розсилка тут губиться, тому краще менше, але точніше.</p></span></div>}
        </div></section>
      )}

      {questions.length > 0 && <section className="part"><h2>Що уточнити в резюме</h2><ul>{questions.map((q) => <li key={q}>{q}</li>)}</ul><Link href="/app/profile#facts">Додати відповіді як факти</Link></section>}
      <p className="muted small" style={{ marginTop: 40 }}>Вакансії з Djinni за останні 30 днів, оновлюються двічі на день. Порівняли з {num(jobs.length)} відкритими. <Link href="/how">Як рахуємо</Link></p>
      <p className="muted small">Звіт рахується щоразу заново і завжди безкоштовний.</p>
    </div>
  );
}
