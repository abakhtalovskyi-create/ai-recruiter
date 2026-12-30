import Link from "next/link";
import { redirect } from "next/navigation";
import { followUp, plural, skillName, skillSpans } from "@air/core";
import { type AppRow, linkToken, listApplications, loadProfile, sentThisWeek } from "@air/db";
import { Refresh } from "@/components/client";
import { Reading, Upload } from "@/components/cv";
import { FollowUp } from "@/components/follow-up";
import { MyField } from "@/components/pictures";
import { Prefs } from "@/components/prefs";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { lastCv, prefValues } from "@/lib/cv-view";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { jobHref } from "@/lib/href";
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
          <p>{last?.status === "failed" ? "Ми подивимося на нього вручну. Швидше буде спробувати інший файл: PDF із Word або Google Docs." : last ? "Ми не знайшли місць роботи чи результатів, на які можна спертися. Допиши їх і завантаж ще раз." : "Випишемо досвід і навички, ти перевіриш, і побачиш вакансії, де маєш шанс і де відповідають. PDF, DOCX або TXT, до 8 МБ."}</p>
        </Upload>
        <div className="after">
          <div><h2>Факти залишаються твоїми</h2><p>Кожен можна виправити або прибрати. Без твого «правда» він нікуди не піде.</p></div>
          <div><h2>Роботодавці резюме не бачать</h2><p>Надсилаєш тільки ти. Видалити все можна однією кнопкою в налаштуваннях.</p></div>
          <div><h2>Немає резюме під рукою?</h2><p>Експортуй профіль LinkedIn або Djinni у PDF, цього досить для початку.</p></div>
        </div>
      </div>
    );
  }

  const [{ items, decisions }, apps, sent, [tg]] = await Promise.all([rankedFor(p), listApplications(sql, user.id), sentThisWeek(sql, user.id), sql`select telegram_chat_id from profiles where user_id = ${user.id}`]);
  const done = new Set(apps.map((a) => a.jobId));
  const rows = items.filter((x) => decisions.get(x.job.id)?.decision !== "skip" && !done.has(x.job.id)).map((x) => toRow(x, decisions.get(x.job.id)?.decision));
  const start = rows.filter((r) => r.tier === "start"), saved = rows.filter((r) => r.decision), fresh = rows.filter((r) => r.age < 1).length;
  const due = apps.filter((a) => ["submitted", "viewed"].includes(a.status) && a.remindAt && a.remindAt <= new Date()), talks = apps.filter((a) => ["screen", "interview", "final"].includes(a.status));
  const best = [...saved, ...start, ...rows].filter((r, i, all) => all.indexOf(r) === i).slice(0, Math.max(1, 3 - Math.min(2, due.length) - Math.min(1, talks.length)));
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  const title = start.length ? `${start.length} ${plural(start.length, "вакансія", "вакансії", "вакансій")}, де ти підходиш і де відповідають` : rows.length ? `${rows.length} ${plural(rows.length, "вакансія", "вакансії", "вакансій")} під тебе зараз` : "Нових вакансій під тебе поки немає";
  return (
    <div className="page">{flash}
      {parsing && <><Refresh /><p className="notice" role="status">Читаємо нове резюме. Поки показуємо вакансії за попереднім.</p></>}
      {last?.status === "failed" && <p className="notice">Нове резюме прочитати не вдалося, поки працюємо з попереднім. <Link href="/app/cv">Завантажити інший файл</Link></p>}
      <section className="mine">
        <div className="between" style={{ alignItems: "flex-start" }}>
          <h1>{title}</h1>
          <div className="week" title="П’ять точних відгуків на тиждень дають більше, ніж п’ятдесят однакових"><span>Відгуків за тиждень:<br /><b>{sent} з {WEEK_GOAL}</b></span><span className="goal" aria-hidden="true">{Array.from({ length: WEEK_GOAL }, (_, i) => <i key={i} className={i < sent ? "on" : ""} />)}</span></div>
        </div>
        {rows.length > 0 ? <MyField rows={rows} /> : <p style={{ marginTop: 16, fontSize: 18 }}>Список оновлюється двічі на день. Найшвидше його розширить ще одна посада або формат <Link href="/app/profile">у профілі</Link>.</p>}
        <div className="row" style={{ marginTop: 10 }}><Link className="btn" href="/app/jobs">Переглянути всі {rows.length || ""}</Link>{fresh > 0 && <span>{fresh} {plural(fresh, "з’явилася", "з’явилися", "з’явилися")} за добу</span>}</div>
      </section>

      <section className="part">
        <h2>На сьогодні</h2>
        {talks.slice(0, 1).map((a) => (
          <div key={a.id} className="todo"><div><h3>Підготуйся до розмови з {a.company}</h3><p className="muted">{a.title}. Зібрали, про що розповісти і про що можуть спитати.</p></div><Link className="btn sm" href={`${jobHref(a.jobId)}#interview`}>Готуватися</Link></div>
        ))}
        {due.slice(0, 2).map((a) => <FollowUp key={a.id} id={a.id} url={a.url} title={`Нагадай про себе: ${a.company}`} note={`${a.title}, ${waited(a)} ${plural(waited(a), "день", "дні", "днів")} без відповіді`} text={followUp({ title: a.title, days: waited(a) })} />)}
        {best.map((r) => (
          <div key={r.id} className="todo"><div><h3>{r.decision ? "Збережено: " : ""}{r.title}, {r.company}</h3><p className="muted">{r.line}{r.gaps ? `. Бракує: ${r.gaps}` : ". Є все, що просять"}{r.pay && `. ${r.pay}`}</p></div><Link className="btn ghost sm" href={`${jobHref(r.id)}#draft`}>Скласти відгук</Link></div>
        ))}
        {!best.length && !due.length && !talks.length && <p className="muted">Термінового немає. Можна перевірити <Link href="/app/report">звіт</Link>: там видно, що розширить вибір.</p>}
      </section>

      {apps.length > 0 && (
        <section className="part">
          <h2>Заявки</h2>
          <div className="stages">{STAGES.map(([name, st]) => { const n = apps.filter((a) => st.includes(a.status)).length; return (
            <Link key={name} href="/app/applications"><b>{n}</b><br /><span className="small">{name}</span><span className="queue" aria-hidden="true">{Array.from({ length: Math.min(n, 40) }, (_, i) => <i key={i} />)}</span></Link>
          ); })}</div>
        </section>
      )}
      {!tg?.telegram_chat_id && bot && secret && (
        <section className="part line" style={{ borderTop: "1px solid var(--line)" }}><span><b>Нові вакансії щоранку в Telegram</b><p className="muted">О 9:00 за Києвом, лише ті, що тобі підходять, і нагадування про заявки.</p></span><a className="btn ghost sm" href={`https://t.me/${bot}?start=${linkToken(user.id, secret)}`} target="_blank" rel="noopener noreferrer">Підключити</a></section>
      )}
    </div>
  );
}
