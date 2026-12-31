"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { plural } from "@air/core/src/text";
import { check } from "@/app/actions";
import type { Verdict } from "@/lib/check";
import { Submit } from "./client";
import { ReplyMark } from "./reply";
import { Cat, Door } from "./scene";

/** Everybody who already stands at this door, and you at the end of the line. */
function Queue({ n }: { n: number }) {
  return (
    <div className="queue" aria-hidden="true">
      {Array.from({ length: Math.min(n, 60) }, (_, i) => <i key={i} />)}{n > 60 && <span className="small">і ще {n - 60}</span>}<i className="you" />
    </div>
  );
}

export function CheckVacancy({ examples, sample, guest }: { examples: { t: string; c: string; u: string }[]; sample: Verdict | null; guest: boolean }) {
  const [state, action] = useActionState(check, null);
  const [url, setUrl] = useState(""), answer = useRef<HTMLDivElement>(null);
  // On a phone the answer opens below the fold, where nobody would look for it.
  useEffect(() => { if (state && innerWidth <= 860) answer.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [state]);
  const v = state?.ok ? state.v : state ? null : sample, mine = !!v?.id && (guest ? `/register?job=${encodeURIComponent(v.id)}` : `/app/jobs/${encodeURIComponent(v.id)}`);
  return (
    <div className="intercom">
      <i className="grille" aria-hidden="true" /><i className={`lamp l${v?.level ?? 0}`} aria-hidden="true" />
      <form action={action}>
        <label htmlFor="vacancy">Посилання на вакансію з Djinni</label>
        <div className="ask">
          <input id="vacancy" name="url" type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="djinni.co/jobs/…" autoComplete="off" required />
          <Submit busy="Дзвонимо…">Подзвонити</Submit>
        </div>
      </form>
      <form action={action} className="bells">
        <span>Або натисни готовий дзвінок:</span>
        {examples.map((e) => <button key={e.u} name="url" value={e.u} onClick={() => setUrl(e.u)}><i aria-hidden="true" />{e.t}, {e.c}</button>)}
      </form>
      <div aria-live="polite" ref={answer} className="screen">
        {state && !state.ok && <p className="oops">{state.error}.</p>}
        {v && (
          <div className="verdict" key={v.url}>
            {!state && <p className="small">Приклад, справжня вакансія з Djinni просто зараз</p>}
            <span className="row"><ReplyMark level={v.level} label={false} /><b>{v.line}</b></span>
            <h3>{v.headline}</h3>
            <p><a href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a>, {v.company}</p>
            {v.ahead != null && <><Queue n={v.ahead} /><p className="small">{v.ahead ? `За 30 днів сюди надіслали ${v.ahead} ${plural(v.ahead, "відгук", "відгуки", "відгуків")}. Прапорець це ти` : "За 30 днів сюди ще ніхто не стукав"}</p></>}
            <table className="sheet"><tbody>
              {v.facts.map((f, i) => <tr key={i}><td>{f.name}</td><td className={f.good === true ? "good" : f.good === false ? "poor" : ""}>{f.text}</td></tr>)}
              {v.skills.length > 0 && <tr><td>Просять</td><td>{v.skills.join(", ")}</td></tr>}
            </tbody></table>
            {mine ? <div className="row" style={{ marginTop: 18 }}><Link className="btn" href={mine}>Чи підходжу я?</Link>{guest && <span className="small">Порівняємо з твоїм резюме, безкоштовно</span>}</div> : guest && <p style={{ marginTop: 18 }}><Link href="/register">Знайти схожі, де я підходжу</Link></p>}
          </div>
        )}
      </div>
    </div>
  );
}

const CV = [
  "Python-розробниця, 4 роки досвіду",
  "Переписала імпорт товарів на Celery і Redis: замість 2 годин він триває 15 хвилин",
  "Зробила REST API замовлень на Django, 40 000 замовлень на місяць",
  "Налаштувала Docker для команди з 6 людей",
  "КПІ, прикладна математика, 2020",
];
const LETTER: { text: string; from?: number }[] = [
  { text: "Добрий день!" }, { text: "Я Python-розробниця з чотирма роками досвіду.", from: 0 },
  { text: "В останньому проєкті скоротила імпорт товарів з 2 годин до 15 хвилин, перенісши його на Celery і Redis.", from: 1 },
  { text: "API замовлень, який я зробила на Django, обробляє 40 000 замовлень на місяць.", from: 2 },
  { text: "Готова розповісти деталі на дзвінку." },
];

/** Point at a sentence and see the CV line it stands on. */
export function Proof() {
  const [on, setOn] = useState(1);
  return (
    <div className="desk">
      <div className="sheet-a4 cv">
        <h3>Резюме, приклад</h3>
        {CV.map((l, i) => <p key={i}><span className={`src ${on === i ? "on" : ""}`}>{l}</span></p>)}
        <Cat pose="sleep" size={84} />
      </div>
      <div className="sheet-a4 letter">
        <h3>Відгук на вакансію Python Developer</h3>
        <p>{LETTER.map((l, i) => l.from == null ? <span key={i}>{l.text} </span>
          : <span key={i}><span role="button" tabIndex={0} className={`claim ${on === l.from ? "on" : ""}`} onPointerEnter={() => setOn(l.from!)} onFocus={() => setOn(l.from!)} onClick={() => setOn(l.from!)}>{l.text}</span> </span>)}<span className="struck">Маю досвід із Kubernetes.</span></p>
        <p className="red">Вакансія просить Kubernetes, а в резюме його немає. Викреслюю.</p>
      </div>
      <svg className="pencil" viewBox="0 0 230 26" width="230" aria-hidden="true"><path d="M0 13l30-9v18z" fill="#f0d2a4" /><path d="M0 13l10-3v6z" fill="#c8301f" /><path d="M30 4h168v18H30z" fill="#d23b28" /><path d="M30 10h168v6H30z" fill="#e85a45" /><path d="M198 4h10v18h-10z" fill="#c9cfdb" /><path d="M208 4h14q8 0 8 9t-8 9h-14z" fill="#f2a7a0" /></svg>
    </div>
  );
}

const DOORS: { note: string; name: string; answer: string }[] = [
  { note: "Ми вам передзвонимо", name: "у дерматині", answer: "Тук-тук. Тиша. Телевізор працює, але ніхто не відчиняє." },
  { note: "Дякуємо за інтерес до вакансії", name: "дерев’яні", answer: "Тук-тук. З-за дверей висунули стандартну відповідь і зачинилися." },
  { note: "Заходь, відчинено", name: "зі світлом під порогом", answer: "Тук-тук. Відчинили! Кота на ім’я Офер теж було видно, але це не точно." },
  { note: "Вакансія на паузі. Скоро повернусь", name: "залізні", answer: "Тук-тук. Записка тут з весни, під нею ще одна така сама." },
  { note: "Тестове залиште під дверима", name: "зелені", answer: "Тук-тук. Тестове забрали. Кроки віддаляються." },
];
/** A stairwell where one can knock. Four doors stay shut, and that is the whole point. */
export function Stairwell() {
  const [at, setAt] = useState<{ i: number; n: number } | null>(null);
  return (
    <div className="stairs">
      <div className="doors">{DOORS.map((d, i) => (
        <button key={i} type="button" className={`door ${i === 2 ? "lit" : ""} ${at?.i === i ? "knocked" : ""}`} aria-label={`Постукати у двері ${d.name}. На них записка: ${d.note}`} onClick={() => setAt({ i, n: (at?.n ?? 0) + 1 })}>
          <Door key={at?.i === i ? at.n : 0} kind={[0, 1, 4, 2, 3][i]!} />{i === 2 && <span className="inside"><Cat pose="front" size={64} /></span>}<span className="note">{d.note}</span>
        </button>))}
      </div>
      <p className="heard" role="status">{at ? DOORS[at.i]!.answer : "Спробуй, постукай у будь-які."}</p>
    </div>
  );
}

/** Somebody left the door open for you: the picture next to the login forms. */
export const Doorstep = ({ note }: { note: string }) => <aside aria-hidden="true"><div className="door lit knocked"><Door kind={4} /><span className="inside"><Cat pose="front" size={130} /></span></div><p>{note}</p></aside>;
