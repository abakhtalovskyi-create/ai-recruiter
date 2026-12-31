import type { Metadata } from "next";
import { CROWD, GOOD_FIT, OLD_DAYS, REPLY_TEXT, type ReplyLevel, SILENT_DAYS, plural, replyLevel } from "@air/core";
import { Reach, support } from "@/components/offer";
import { ReplyMark } from "@/components/reply";
import { sql } from "@/lib/db";
import { currentJobs } from "@/lib/jobs";
import { ago, num } from "@/lib/ui";
import { Keeper } from "@/components/notices";

export const metadata: Metadata = { title: "Як ми рахуємо, чи відповідає рекрутер" };
const FROM: Record<ReplyLevel, string> = { 3: "High і Very high", 2: "Medium", 1: "Low і Very low", 0: "рівня на сторінці немає" };

export default async function How() {
  const [jobs, [t]] = await Promise.all([currentJobs(), sql<{ at: Date | null }[]>`select max(last_seen_at) as at from jobs where closed_at is null`]);
  const by = ([3, 2, 1, 0] as ReplyLevel[]).map((l) => ({ l, n: jobs.filter((j) => replyLevel(j) === l).length })), all = jobs.length;
  return (
    <main className="plain wrap"><article>
      <h1>Як ми рахуємо, чи відповідає рекрутер</h1>
      <p className="lead">Ми не вгадуємо. Djinni сам показує на сторінці вакансії, як часто тут відповідають і коли відповідали востаннє. Ми збираємо це в одне місце і порівнюємо.</p>
      {all > 0 && <><h2>Зараз порівнюємо {num(all)} {plural(all, "вакансію", "вакансії", "вакансій")} за останні 30 днів</h2>
        <table className="sheet"><thead><tr><th>Що пишемо ми</th><th>Що на Djinni</th><th className="r">Вакансій</th></tr></thead><tbody>{by.map((b) => <tr key={b.l}><td><ReplyMark level={b.l} label={false} /> {REPLY_TEXT[b.l]}</td><td>{FROM[b.l]}</td><td className="r">{num(b.n)}</td></tr>)}</tbody></table>
        {t?.at && <p className="muted small">Останнє оновлення {ago(t.at)}.</p>}</>}
      <h2>Коли оновлюємо</h2><p>Список вакансій двічі на день, сторінку кожної вакансії приблизно раз на добу. Поруч із вердиктом видно, коли ми дивилися востаннє.</p>
      <h2>Коли радимо подаватися</h2><p>Збіг із твоїм резюме від {GOOD_FIT} зі 100, рекрутер відповідає активно, а за 30 днів прийшло не більше ніж {CROWD} відгуків.</p>
      <h2>Коли попереджаємо, що вакансія може бути неактивною</h2><p>Вона висить понад {OLD_DAYS} днів, рекрутер мовчить понад {SILENT_DAYS}, її перевиставляли або опис схожий на збір резюме «на майбутнє». Причину завжди пишемо поруч.</p>
      <h2>Чого це не означає</h2><p>Активний рекрутер може не відповісти саме тобі, а там, де відповідають рідко, можуть відповісти. Число відгуків це всі за 30 днів, частину вже могли розглянути. Як саме Djinni рахує свій рівень, він публічно не пояснює, тому відсотків ми не вигадуємо.</p>
      <h2>Чи можна купити місце вище</h2><p>Ні. Роботодавці нам не платять, порядок у списку залежить лише від твого збігу, відповідей і черги.</p>
      {support().any && <><h2>Знайшли помилку?</h2><p>Напиши: <Reach />. Роботодавцям відповідаємо теж.</p></>}
    </article><Keeper>Вікна рахуємо щодня. Кіт перевіряє.</Keeper></main>
  );
}
