import "server-only";
import { type Job, CROWD, OLD_DAYS, SILENT_DAYS, djinniPosting, ghostScore, replyLevel, replyLine, jobAsks, skillName } from "@air/core";
import { rowToJob } from "@air/db";
import { sql } from "./db";
import { daysSince } from "./market";
import { WORKPLACE, day, salary } from "./ui";

export interface Verdict {
  /** Set when the vacancy is in our base, so that a guest can come back to it with a CV. */ id: string | null;
  title: string; company: string; url: string; level: 0 | 1 | 2 | 3; headline: string; line: string; ahead: number | null;
  facts: { name: string; text: string; good: boolean | null }[]; skills: string[];
}
export type CheckState = { ok: true; v: Verdict } | { ok: false; error: string } | null;

function judge(j: Job, known = true): Verdict {
  const g = ghostScore(j, { now: new Date() }), level = replyLevel(j), s = j.signals ?? {}, last = daysSince(s.lastRespondedAt), pay = salary(j.salary);
  const age = daysSince(j.publishedAt ?? j.firstSeenAt);
  const headline = g.band === "high" ? "Є ознаки неактивної вакансії" : level === 3 ? ((s.applications30d ?? 0) > CROWD ? "Відповідають, але черга довга" : "Варто подаватися")
    : level === 2 ? "Відповідають не всім" : level === 1 ? (last != null && last <= 7 ? "Відповідають рідко, але рекрутер активний" : last != null && last <= SILENT_DAYS ? "Відповідають рідко" : "Відповідають рідко, шукай кращі варіанти")
      : last != null ? `Рівень ще невідомий, востаннє відповідали ${last === 0 ? "сьогодні" : day(s.lastRespondedAt)}` : "Djinni ще не показує, чи тут відповідають";
  const facts: Verdict["facts"] = [];
  if (last != null) facts.push({ name: "Остання відповідь рекрутера", text: last === 0 ? "сьогодні" : day(s.lastRespondedAt), good: last <= 7 ? true : last > SILENT_DAYS ? false : null });
  if (age != null) facts.push({ name: "Опубліковано", text: day(j.publishedAt ?? j.firstSeenAt), good: age > OLD_DAYS ? false : null });
  if (s.confirmedHires) facts.push({ name: "Наймали через цей сайт", text: "так, це підтверджено", good: true });
  facts.push({ name: "Зарплата", text: pay ?? "не вказано", good: pay ? true : null });
  facts.push({ name: "Формат", text: WORKPLACE[j.workplace] ?? "Не вказано", good: null });
  for (const x of g.signals) if (x.points > 0 && !["age_30", "age_45", "age_90", "slow_responses", "silent"].includes(x.code)) facts.push({ name: "Зверни увагу", text: x.reason, good: false });
  return { id: known ? j.id : null, title: j.title, company: j.company, url: j.url, level, headline, line: replyLine(j), ahead: s.applications30d ?? null, facts, skills: jobAsks(j).required.map(skillName).slice(0, 12) };
}

// One small window for everybody: live look-ups go to somebody else's site, so they stay rare.
const hits: number[] = [];
const allowed = () => {
  const now = Date.now();
  while (hits.length && now - hits[0]! > 60_000) hits.shift();
  return hits.length < 20 && !!hits.push(now);
};

/** Reads one Djinni vacancy by its address: from our base, or live when we have not seen it yet. */
export async function checkVacancy(input: string): Promise<CheckState> {
  const m = input.trim().match(/djinni\.co\/(?:[a-z]{2}\/)?jobs\/(\d{3,9})(-[\w-]{1,200})?/i);
  if (!m) return { ok: false, error: "Встав посилання на вакансію з Djinni, наприклад djinni.co/jobs/842563-media-director" };
  const [row] = await sql`select * from jobs where source = 'djinni' and external_id = ${m[1]!}`;
  if (row?.signals?.responseActivity) return { ok: true, v: judge(rowToJob(row as never)) };
  const path = row ? new URL(row.url as string).pathname : m[2] ? `/jobs/${m[1]}${m[2]}/` : null;
  if (!path) return { ok: false, error: "Скопіюй адресу вакансії повністю, разом із назвою після номера" };
  if (!allowed()) return row ? { ok: true, v: judge(rowToJob(row as never)) } : { ok: false, error: "Зараз багато перевірок. Спробуй за хвилину" };
  try {
    const res = await fetch(`https://djinni.co${path}`, { signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0 (compatible; job-search-assistant)" }, redirect: "error" });
    const job = res.ok ? djinniPosting(await res.text(), new Date()) : undefined;
    if (job) return { ok: true, v: judge(job, false) };
  } catch { /* falls through to what we know */ }
  return row ? { ok: true, v: judge(rowToJob(row as never)) } : { ok: false, error: "Не вдалося прочитати цю вакансію. Можливо, її вже закрили" };
}

/** A ready answer for the first page, so a guest sees what a check gives before pasting anything. */
export async function sampleCheck(id: string): Promise<Verdict | null> {
  const [row] = await sql`select * from jobs where id = ${id}`;
  return row ? judge(rowToJob(row as never)) : null;
}
