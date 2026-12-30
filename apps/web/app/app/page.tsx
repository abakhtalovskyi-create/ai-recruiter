import Link from "next/link";
import { plural } from "@air/core";
import { linkToken, listApplications, loadProfile } from "@air/db";
import { Refresh } from "@/components/client";
import { JobCard } from "@/components/job-card";
import { Notice } from "@/components/notice";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rankedFor } from "@/lib/ranked";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const { error } = await searchParams;
  const [last] = await sql<{ status: string }[]>`select status from cv_uploads where user_id = ${user.id} order by created_at desc limit 1`;
  const p = await loadProfile(sql, user.id);
  const [tg] = await sql`select telegram_chat_id from profiles where user_id = ${user.id}`;
  const linked = !!tg?.telegram_chat_id;
  const facts = p?.facts.length ?? 0, confirmed = p?.facts.filter((f) => f.confirmed).length ?? 0;
  const parsing = last?.status === "parsed" || last?.status === "processing";
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  const tgLink = bot && secret && !linked ? `https://t.me/${bot}?start=${linkToken(user.id, secret)}` : null;

  if (!confirmed) {
    const step = facts ? 2 : 1;
    return (
      <>
        <h1>Почнемо з резюме</h1>
        <p className="muted">Два кроки до звіту про твій пошук роботи.</p>
        <Notice error={error} />
        {parsing && <Refresh />}
        <ol className="steps card">
          <li className={step > 1 ? "done" : "now"}>
            <div>
              <h2>Завантаж резюме</h2>
              {parsing ? <p role="status">Розбираємо резюме. Зазвичай це кілька хвилин, сторінка оновиться сама. Її можна закрити, усе збережеться.</p>
                : last?.status === "failed" ? <><p>Автоматично розібрати резюме не вдалося, ми подивимося вручну. Можеш також спробувати інший файл.</p><Link className="btn ghost" href="/app/cv">Завантажити інший файл</Link></>
                : step > 1 ? <p className="muted">Готово, знайшли {facts} {plural(facts, "факт", "факти", "фактів")}. <Link href="/app/cv">Завантажити інше</Link></p>
                : last ? <><p>У резюме не знайшлося досвіду чи досягнень, на які можна спертися. Додай їх у файл і завантаж ще раз.</p><Link className="btn" href="/app/cv">Завантажити резюме</Link></>
                : <><p className="muted">PDF, DOCX або TXT, до 8 МБ.</p><Link className="btn" href="/app/cv">Завантажити резюме</Link></>}
            </div>
          </li>
          <li className={step === 2 ? "now" : ""}>
            <div>
              <h2>Перевір факти</h2>
              <p className="muted">Познач, що з виписаного правда. Лише це потрапить у твої відгуки.</p>
              {step === 2 && <Link className="btn" href="/app/profile#facts">Перевірити факти</Link>}
            </div>
          </li>
          <li><div><h2>Отримай звіт і вакансії</h2><p className="muted">Скільки вакансій тобі підходить, з яких почати і що розширить вибір.</p></div></li>
        </ol>
      </>
    );
  }

  const [{ items, decisions }, apps] = await Promise.all([rankedFor(p!), listApplications(sql, user.id)]);
  const open = items.filter((x) => !decisions.has(x.job.id));
  const answered = apps.filter((a) => !["submitted", "ghosted", "withdrawn"].includes(a.status)).length;
  const interviews = apps.filter((a) => ["interview", "final", "offer"].includes(a.status)).length;
  return (
    <>
      <h1>Огляд</h1>
      <p className="muted">{p!.headline ?? p!.targetRoles.join(", ")}</p>
      <Notice error={error} />
      {parsing && <><Refresh /><p className="notice" role="status">Розбираємо нове резюме. Поки показуємо вакансії за попереднім.</p></>}
      {last?.status === "failed" && <p className="notice warn">Нове резюме не вдалося розібрати, поки працюємо з попереднім. <Link href="/app/cv">Завантажити інший файл</Link></p>}
      <div className="stats">
        <div><b>{items.length}</b><span>{plural(items.length, "відкрита вакансія під тебе", "відкриті вакансії під тебе", "відкритих вакансій під тебе")}</span></div>
        <div><b>{apps.length}</b><span>{plural(apps.length, "заявка", "заявки", "заявок")}</span></div>
        <div><b>{answered}</b><span>{plural(answered, "відповідь", "відповіді", "відповідей")}</span></div>
        <div><b>{interviews}</b><span>інтервʼю</span></div>
      </div>
      {!linked && tgLink && (
        <div className="card between">
          <div><h2>Нові вакансії щоранку в Telegram</h2><p className="muted">О 9:00 за Києвом, лише ті, що тобі підходять.</p></div>
          <a className="btn" href={tgLink} target="_blank" rel="noopener noreferrer">Підключити Telegram</a>
        </div>
      )}
      <div className="between"><h2>З чого почати сьогодні</h2><Link href="/app/jobs">Усі вакансії</Link></div>
      {open.slice(0, 5).map((x) => <JobCard key={x.job.id} item={x} />)}
      {!open.length && <div className="card"><p>Нових вакансій під твої умови зараз немає. Ми оновлюємо список двічі на день.</p><p className="muted">Найшвидше розширити вибір: додати ще одну посаду або формат роботи <Link href="/app/profile">у профілі</Link>.</p></div>}
    </>
  );
}
