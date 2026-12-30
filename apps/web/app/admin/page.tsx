import Link from "next/link";
import { overview, recentAdminLog, sourceHealth, statusKeys } from "@air/db";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { wfpConfig } from "@/lib/pay";
import { SOURCE, ago, dayTime } from "@/lib/ui";

const ACTION: Record<string, string> = {
  reset_link: "посилання для нового пароля", block: "закрито доступ", unblock: "відкрито доступ", delete_user: "видалено користувача", cv_retry: "резюме знову в черзі",
  cv_open: "відкрито резюме", cv_by_hand: "розібрано резюме вручну", crawl_djinni: "запущено збір Djinni", enrich_djinni: "запущено збір статистики", crawl_jooble: "запущено збір Jooble",
  query: "змінено запит збору", close_job: "прибрано вакансію",
};
const LLM: Record<string, string> = { api: "через ключ API", cli: "через підписку Claude", none: "не налаштовано" };
const old = (d: Date | null | undefined, hours: number) => !d || Date.now() - d.getTime() > hours * 3_600_000;

function Check({ name, state, children }: { name: string; state: "ok" | "warn" | "bad" | ""; children: React.ReactNode }) {
  return <tr><td><b>{name}</b></td><td><span className={`tag ${state}`}>{{ ok: "працює", warn: "увага", bad: "проблема", "": "вимкнено" }[state]}</span></td><td>{children}</td></tr>;
}

export default async function Admin() {
  await requireAdmin();
  const [o, sources, keys, log] = await Promise.all([overview(sql), sourceHealth(sql), statusKeys(sql), recentAdminLog(sql, 15)]);
  const w = keys.get("worker"), backup = keys.get("backup");
  const workerUp = !old(w?.at, 0.05); // three minutes: it reports every 30 seconds
  const llm = String(w?.value.llm ?? "none"), bot = w?.value.bot === true, jooble = w?.value.jooble === true;
  const funnel = [["Зареєструвалися", o.users], ["Завантажили резюме", o.withCv], ["Підтвердили факти", o.confirmed], ["Склали відгук", o.drafted], ["Подалися", o.applied]] as const;
  return (
    <>
      <h1>Стан продукту</h1>
      <div className="stats">
        <div><b>{o.users}</b><span>користувачів, +{o.new7d} за тиждень</span></div>
        <div><b>{o.active7d}</b><span>активні за 7 днів</span></div>
        <div><b>{o.applications}</b><span>заявок</span></div>
        <div><b>{o.interviews}</b><span>дійшли до інтервʼю, з них оферів {o.offers}</span></div>
        <div><b>₴{o.revenue30d}</b><span>оплачено за 30 днів, платних {o.paying}</span></div>
      </div>
      <div className="cols">
        <section className="card">
          <h2>Шлях користувача</h2>
          <table><tbody>{funnel.map(([t, n]) => <tr key={t}><td>{t}</td><td className="num">{n}</td><td className="num muted">{o.users ? Math.round((n / o.users) * 100) : 0}%</td></tr>)}
            <tr><td>Підключили Telegram</td><td className="num">{o.telegram}</td><td className="num muted">{o.users ? Math.round((o.telegram / o.users) * 100) : 0}%</td></tr></tbody></table>
        </section>
        <section className="card">
          <h2>Черга і вакансії</h2>
          <table><tbody>
            <tr><td>Резюме чекають на розбір</td><td className="num">{o.cvWaiting}</td></tr>
            <tr><td><Link href="/admin/cv">Резюме, які не розібралися</Link></td><td className="num">{o.cvFailed}</td></tr>
            <tr><td><Link href="/admin/jobs">Відкриті вакансії</Link></td><td className="num">{o.openJobs}</td></tr>
            <tr><td>Нові за добу</td><td className="num">{o.newJobs24h}</td></tr>
          </tbody></table>
        </section>
      </div>
      <section className="card scroll">
        <h2>Система</h2>
        <table>
          <thead><tr><th>Частина</th><th>Стан</th><th>Подробиці</th></tr></thead>
          <tbody>
            <Check name="Фонові задачі" state={workerUp ? "ok" : "bad"}>{workerUp ? `на звʼязку, ${ago(w?.at)}` : `не відповідають, востаннє ${ago(w?.at)}. Без них не розбираються резюме і не збираються вакансії.`}</Check>
            <Check name="Розбір резюме" state={llm === "none" ? "warn" : "ok"}>{LLM[llm]}{llm === "none" && ", резюме чекають на ручний розбір"}</Check>
            {sources.map((s) => {
              if (s.source === "dou" || (s.source === "jooble" && !jooble)) return <Check key={s.source} name={SOURCE[s.source] ?? s.source} state="">{s.source === "dou" ? "потрібна згода DOU" : "немає ключа API"}</Check>;
              return <Check key={s.source} name={SOURCE[s.source] ?? s.source} state={old(s.lastOk, 20) ? "bad" : s.failed24h ? "warn" : "ok"}>
                {s.open} відкритих, збір {ago(s.lastOk)}{s.failed24h > 0 && `, помилок за добу ${s.failed24h}: ${s.lastError?.slice(0, 120)}`}</Check>;
            })}
            <Check name="Telegram-бот" state={bot ? "ok" : ""}>{bot ? "добірка о 9:00" : "немає токена"}</Check>
            <Check name="Оплата" state={wfpConfig() ? "ok" : ""}>{wfpConfig() ? `WayForPay${process.env.PAYWALL === "1" ? "" : ", але доступ поки відкритий усім"}` : "WayForPay не підключено"}</Check>
            <Check name="Резервні копії" state={!backup ? "" : old(backup.at, 26) ? "bad" : "ok"}>{backup ? `остання ${ago(backup.at)}` : "ще не було"}</Check>
          </tbody>
        </table>
      </section>
      {log.length > 0 && (
        <section className="card scroll">
          <h2>Дії адміністраторів</h2>
          <table><tbody>{log.map((l, i) => <tr key={i}><td className="muted num">{dayTime(l.at)}</td><td>{l.email ?? "видалений адмін"}</td><td>{ACTION[l.action] ?? (l.action.startsWith("gift_") ? `подаровано днів: ${l.action.slice(5)}` : l.action)}</td></tr>)}</tbody></table>
        </section>
      )}
    </>
  );
}
