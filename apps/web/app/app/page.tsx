import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { followUp, plural, skillName, skillSpans } from "@air/core";
import { type AppRow, linkToken, listApplications, loadProfile, sentThisWeek } from "@air/db";
import { Refresh } from "@/components/client";
import { Reading, Upload } from "@/components/cv";
import { FollowUp } from "@/components/follow-up";
import { MyField } from "@/components/pictures";
import { Prefs } from "@/components/prefs";
import { ReplyMark } from "@/components/reply";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { lastCv, prefValues } from "@/lib/cv-view";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { jobHref } from "@/lib/href";
import { myAccess } from "@/lib/pay";
import { rankedFor } from "@/lib/ranked";
import { toRow } from "@/lib/rows";

const WEEK_GOAL = 5;
const waited = (a: AppRow) => Math.floor((Date.now() - (a.submittedAt ?? a.statusChangedAt).getTime()) / 86_400_000);
const STAGES: [string, string[]][] = [["чекають на відповідь", ["submitted", "viewed"]], ["розмовляють із рекрутером", ["screen"]], ["на інтерв’ю", ["interview", "final"]], ["офери", ["offer"]]];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const { error } = await searchParams, flash = <Flash text={error && errorText(error)} bad />;
  const [last, p] = await Promise.all([lastCv(user.id), loadProfile(sql, user.id)]);
  const parsing = last?.status === "parsed" || last?.status === "processing";

  if (!p?.facts.some((f) => f.confirmed)) {
    if (p?.facts.length) redirect("/app/cv/check");
    if (parsing) {
      const spans = skillSpans(last.text), names = [...new Set(spans.map((s) => s.key))].map(skillName);
      return (
        <div className="page">{flash}
          <div className="head"><div><h1>Поки читаємо, скажи, що шукаєш</h1></div></div>
          <div className="read"><Reading text={last.text} spans={spans} since={last.at.toISOString()} names={names} /><Prefs v={prefValues(p!, last.text)} auto /></div>
        </div>
      );
    }
    return (
      <div className="page">{flash}
        <Upload title={last?.status === "failed" ? "Цей файл прочитати не вдалося" : last ? "У резюме замало про досвід" : "Покажи резюме, а ми покажемо твій ринок"}>
          <p>{last?.status === "failed" ? "Ми подивимося на нього вручну. Швидше буде спробувати інший файл: PDF із Word або Google Docs." : last ? "Ми не знайшли місць роботи чи результатів, на які можна спертися. Допиши їх і завантаж ще раз." : "Випишемо досвід і навички, ти перевіриш, і побачиш вакансії, де маєш шанс і де відповідають. "}</p>
        </Upload>
        <div className="after">
          <div><h2>Хто бачить резюме</h2><p>Ти, модель Claude від Anthropic, яка його читає, і власник сервісу, якщо щось не спрацює. Роботодавці ні: надсилаєш лише ти.</p></div>
          <div><h2>Що з ним далі</h2><p>Випишемо факти, ти підтвердиш правдиві. Видалити все можна однією кнопкою в налаштуваннях.</p></div>
          <div><h2>Немає резюме під рукою?</h2><p>Експортуй профіль LinkedIn або Djinni у PDF чи просто встав текст, цього досить для початку.</p></div>
        </div>
      </div>
    );
  }

  const [{ items, decisions }, apps, sent, [tg], access] = await Promise.all([rankedFor(p), listApplications(sql, user.id), sentThisWeek(sql, user.id), sql`select telegram_chat_id from profiles where user_id = ${user.id}`, myAccess(user.id)]);
  const done = new Set(apps.map((a) => a.jobId));
  const rows = items.filter((x) => decisions.get(x.job.id)?.decision !== "skip" && !done.has(x.job.id)).map((x) => toRow(x, decisions.get(x.job.id)?.decision));
  const start = rows.filter((r) => r.tier === "start"), fits = rows.filter((r) => r.tier !== "maybe").length, partly = rows.length - fits, saved = rows.filter((r) => r.decision), fresh = rows.filter((r) => r.age < 1).length;
  const due = apps.filter((a) => ["submitted", "viewed"].includes(a.status) && a.remindAt && a.remindAt <= new Date()), talks = apps.filter((a) => ["screen", "interview", "final"].includes(a.status));
  const look = rows.filter((r) => !r.decision), best = (start.some((r) => !r.decision) ? look.filter((r) => r.tier === "start") : look).slice(0, 3), now = Math.min(5, start.filter((r) => !r.decision).length);
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  const sum = fits ? `${fits} ${plural(fits, "вакансія тобі підходить", "вакансії тобі підходять", "вакансій тобі підходять")}${partly ? `, ще ${partly} частково` : ""}` : `${partly} ${plural(partly, "вакансія підходить", "вакансії підходять", "вакансій підходять")} тобі частково`;
  const wanted = (await cookies()).get("air_job")?.value, asked = wanted && !done.has(wanted) && !decisions.has(wanted) ? (await sql`select id, title from jobs where id = ${wanted} and closed_at is null`)[0] : undefined;
  const title = now ? `Сьогодні варто глянути ${now} ${plural(now, "вакансію", "вакансії", "вакансій")}` : rows.length ? (fits ? sum : "Точного збігу зараз немає, є часткові") : "Нових вакансій під тебе поки немає";
  return (
    <div className="page">{flash}
      {parsing && <><Refresh /><p className="notice" role="status">Читаємо нове резюме. Поки показуємо вакансії за попереднім.</p></>}
      {last?.status === "failed" && <p className="notice">Нове резюме прочитати не вдалося, поки працюємо з попереднім. <Link href="/app/cv">Завантажити інший файл</Link></p>}
      {asked && <p className="notice between"><span>Перед реєстрацією тебе цікавила <b>{asked.title as string}</b></span><Link className="btn sm" href={jobHref(asked.id as string)}>Чи підходжу я</Link></p>}
      <section className="mine">
        <h1>{title}</h1>
        {rows.length > 0 ? <>
          <p className="mine-sub">{now ? "Ти підходиш, і там активно відповідають. " : fits ? "Там, де ти підходиш, відповідають рідше або черга довга. Почни з найкращих. " : "Найшвидше вибір розширить ще одна посада або формат у профілі. "}</p>
          <div className="best">{best.map((r) => (
            <Link key={r.id} href={jobHref(r.id)}><ReplyMark level={r.level} /><span><b>{r.title}</b><span>{r.company}, {r.where}</span><span className="muted">{r.line}. {r.fit}</span></span>{r.pay && <span className="pay">{r.pay}</span>}</Link>
          ))}</div>
          {best[0] && <Link className="btn big only-small" href={jobHref(best[0].id)}>Почати перегляд</Link>}
          <MyField rows={rows} />
          <p className="between mine-foot"><span>{now || !fits ? `${sum}. ` : ""}{fresh > 0 && `${fresh} ${plural(fresh, "з’явилася", "з’явилися", "з’явилися")} за добу.`}</span><Link href="/app/jobs">Переглянути всі {rows.length}</Link></p>
        </> : <p className="mine-sub">Список оновлюється двічі на день. Найшвидше його розширить ще одна посада або формат <Link href="/app/profile">у профілі</Link>.</p>}
      </section>

      {(talks.length > 0 || due.length > 0 || saved.length > 0) && (
        <section className="part">
          <h2>Чекають на тебе</h2>
          {talks.slice(0, 2).map((a) => (
            <div key={a.id} className="todo"><div><h3>Підготуйся до розмови з {a.company}</h3><p className="muted">{a.title}. Зібрали, про що розповісти і про що можуть спитати.</p></div><Link className="btn sm" href={`${jobHref(a.jobId)}#interview`}>Готуватися</Link></div>
          ))}
          {due.slice(0, 3).map((a) => <FollowUp key={a.id} id={a.id} url={a.url} title={`Нагадай про себе: ${a.company}`} note={`${a.title}, ${waited(a)} ${plural(waited(a), "день", "дні", "днів")} без відповіді`} text={followUp({ title: a.title, days: waited(a) })} />)}
          {saved.slice(0, 3).map((r) => (
            <div key={r.id} className="todo"><div><h3>Збережено: {r.title}, {r.company}</h3><p className="muted">{r.line}. {r.fit}</p></div><Link className="btn ghost sm" href={`${jobHref(r.id)}#draft`}>До відгуку</Link></div>
          ))}
        </section>
      )}

      <section className="part">
        <h2>Цей тиждень</h2>
        <div className="week"><span className="goal" aria-hidden="true">{Array.from({ length: WEEK_GOAL }, (_, i) => <i key={i} className={i < sent ? "on" : ""} />)}</span><span><b>{sent} з {WEEK_GOAL} відгуків.</b> <span className="muted">{sent >= WEEK_GOAL ? "Ціль на тиждень є." : "П’ять точних дають більше, ніж п’ятдесят однакових."}</span></span></div>
        {apps.length > 0 && <div className="stages">{STAGES.map(([name, st]) => { const n = apps.filter((a) => st.includes(a.status)).length; return (
          <Link key={name} href="/app/applications"><b>{n}</b><br /><span className="small">{name}</span><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(n, 40) }, (_, i) => <i key={i} />)}</span></Link>
        ); })}</div>}
      </section>
      {!tg?.telegram_chat_id && bot && secret && (
        <section className="part line" style={{ borderTop: "1px solid var(--line)" }}><span><b>Нові вакансії в Telegram</b><p className="muted">{access.plan === "free" ? "Щопонеділка до п’яти найкращих. З підпискою щоранку о 9:00 і нагадування про заявки." : "Щоранку о 9:00 за Києвом, лише ті, що тобі підходять, і нагадування про заявки."}</p></span><a className="btn ghost sm" href={`https://t.me/${bot}?start=${linkToken(user.id, secret)}`} target="_blank" rel="noopener noreferrer">Підключити</a></section>
      )}
    </div>
  );
}
