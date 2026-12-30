"use client";
import Link from "next/link";
import { useActionState, useCallback, useMemo, useState } from "react";
import { REPLY_TEXT, type ReplyLevel } from "@air/core/src/verdict";
import { plural } from "@air/core/src/text";
import { check } from "@/app/actions";
import type { Spot } from "@/lib/market";
import { Submit } from "./client";
import { type Dot, Dots, type Mark, type Picture } from "./dots";
import { ReplyMark } from "./reply";

const TONE: Record<ReplyLevel, Pick<Dot, "fill" | "stroke">> = {
  3: { fill: "#00754f" }, 2: { fill: "rgba(29,21,34,.62)" }, 1: { fill: "rgba(29,21,34,.2)" }, 0: { stroke: "rgba(29,21,34,.3)" },
};
const NAME: Record<ReplyLevel, string> = { 3: "відповідають активно", 2: "відповідають не всім", 1: "відповідають рідко", 0: "ще немає даних" };
const ORDER: ReplyLevel[] = [3, 2, 1, 0];

/** The whole market as one block of dots, cut by how readily they answer. */
export function waffle(spots: Pick<Spot, "id" | "l">[], tall: number, marks = true) {
  const groups = ORDER.map((l) => ({ l, ids: spots.filter((s) => s.l === l).map((s) => s.id) })).filter((g) => g.ids.length);
  return (w: number): Picture => {
    const dots: Dot[] = [], out: Mark[] = [];
    const mark = (l: ReplyLevel, n: number, x: number, y: number, width?: number) => out.push({ key: String(l), x, y, w: width, node: <><b>{n}</b><span>{NAME[l]}</span></> });
    if (w < 700) {
      // On a phone each answer is its own block, one under another.
      let y = 0;
      const p = Math.max(9, Math.min(17, Math.sqrt((w * tall) / Math.max(1, spots.length)))), cols = Math.floor(w / p);
      for (const g of groups) {
        if (marks) { mark(g.l, g.ids.length, 0, y, w); y += 58; }
        g.ids.forEach((id, i) => dots.push({ id, x: (i % cols) * p + p / 2, y: y + Math.floor(i / cols) * p + p / 2, r: p * 0.38, ...TONE[g.l] }));
        y += Math.ceil(g.ids.length / cols) * p + (marks ? 20 : 0);
      }
      return { height: y, dots, marks: out };
    }
    const head = marks ? 98 : 0, min = marks ? 132 : 0;
    let rows = 5, p = 0, widths: number[] = [];
    for (let r = 5; r <= 40; r++) {
      const cols = groups.map((g) => Math.ceil(g.ids.length / r));
      // The pitch that fills the width once narrow groups get room for their label.
      let q = w / (cols.reduce((a, b) => a + b, 0) + groups.length - 1);
      for (let k = 0; k < 4; k++) {
        const fixed = cols.filter((c) => c * q < min).length * min, free = cols.filter((c) => c * q >= min).reduce((a, b) => a + b, 0) + groups.length - 1;
        q = Math.max(4, (w - fixed) / Math.max(1, free));
      }
      q = Math.min(q, 24);
      if (r > 5 && q * r > tall) break;
      rows = r; p = q; widths = cols.map((c) => Math.max(min, c * q));
    }
    let x = 0;
    groups.forEach((g, k) => {
      if (marks) mark(g.l, g.ids.length, x, 0, Math.max(min, widths[k]!));
      g.ids.forEach((id, i) => dots.push({ id, x: x + Math.floor(i / rows) * p + p / 2, y: head + (rows - 1 - (i % rows)) * p + p / 2, r: p * 0.38, ...TONE[g.l] }));
      x += widths[k]! + p;
    });
    return { height: head + rows * p, dots, marks: out };
  };
}

function Queue({ n }: { n: number }) {
  return (
    <div className="queue" aria-hidden="true">
      {Array.from({ length: Math.min(n, 90) }, (_, i) => <i key={i} />)}{n > 90 && <span className="small">і ще {n - 90}</span>}<i className="you" />
    </div>
  );
}

const WORK: Record<string, string> = { remote: "віддалено", hybrid: "гібрид", onsite: "офіс" };

export function Hero({ spots, fields, start, children }: { spots: Spot[]; fields: readonly string[]; start: string; children: React.ReactNode }) {
  const [field, setField] = useState<number | null>(null), [over, setOver] = useState<string | null>(null), [picked, setPicked] = useState<string | null>(null);
  const shown = useMemo(() => (field === null ? spots : spots.filter((s) => s.g === field)), [spots, field]);
  const draw = useMemo(() => waffle(shown, 300), [shown]);
  const byId = useMemo(() => new Map(spots.map((s) => [s.id, s])), [spots]);
  // What to show before anyone touches a dot: they answer, answered lately, the queue is short, and the card has something to say.
  const best = useMemo(() => {
    const score = (s: Spot) => s.a! + (s.p ?? 30) * 2 + (s.a! < 3 ? 40 : 0) - (s.s ? 40 : 0) - (s.w === "remote" ? 15 : 0) + (s.t.length > 38 ? 40 : 0) + (field === null && s.g > 3 ? 30 : 0);
    return shown.filter((s) => s.l === 3 && s.a != null).sort((a, b) => score(a) - score(b))[0] ?? shown.find((s) => s.l === 3) ?? shown[0];
  }, [shown, field]);
  const id = over ?? (picked && shown.some((s) => s.id === picked) ? picked : best?.id) ?? null, s = id ? byId.get(id) : undefined;
  const active = shown.filter((x) => x.l === 3).length;
  const counts = useMemo(() => fields.map((_, i) => spots.filter((x) => x.g === i).length), [spots, fields]);
  const hover = useCallback((x: string | null) => setOver(x), []);
  return (
    <section className="hero">
      <div className="wrap hero-top">
        <div>{children}</div>
        {s && (
          <article className="slip" aria-live="off">
            <span className="say"><ReplyMark level={s.l} label={false} />{REPLY_TEXT[s.l]}</span>
            <h2>{s.t}</h2>
            <p className="muted small">{[s.c, WORK[s.w], s.s].filter(Boolean).join(" · ")}</p>
            {s.a != null && <><Queue n={s.a} /><p className="small">{s.a ? `${s.a} ${plural(s.a, "людина", "людини", "людей")} перед тобою за 30 днів` : "Перед тобою ще нікого"}</p></>}
            <footer className="small"><a href={s.u} target="_blank" rel="noopener noreferrer">Відкрити на Djinni</a><Link href={start}>Чи підходжу я?</Link></footer>
          </article>
        )}
      </div>
      <div className="wrap fields" role="group" aria-label="Показати вакансії за напрямом">
        <button aria-pressed={field === null} onClick={() => setField(null)}>Усі {spots.length}</button>
        {fields.map((f, i) => i < fields.length - 1 && counts[i]! > 4 && <button key={f} aria-pressed={field === i} onClick={() => setField(i)}>{f} {counts[i]}</button>)}
      </div>
      <div className="wrap"><Dots className="field-dots" draw={draw} scatter={420} minHeight={384} active={id} onHover={hover} onPick={setPicked}
        label={`${shown.length} відкритих вакансій. Відповідають активно: ${active}. ${ORDER.slice(1).map((l) => `${NAME[l]}: ${shown.filter((x) => x.l === l).length}`).join(". ")}`} /></div>
    </section>
  );
}

export function CheckVacancy({ examples }: { examples: { t: string; c: string; u: string }[] }) {
  const [state, action] = useActionState(check, null);
  const [url, setUrl] = useState("");
  const v = state?.ok ? state.v : null;
  return (
    <div>
      <form action={action}>
        <div className="ask">
          <input id="vacancy" name="url" type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="djinni.co/jobs/…" aria-label="Посилання на вакансію з Djinni" autoComplete="off" required />
          <Submit busy="Дивимось…">Перевірити</Submit>
        </div>
      </form>
      <form action={action} className="row small">
        <span className="muted">Або візьми справжню:</span>
        {examples.map((e) => <button key={e.u} className="link" name="url" value={e.u} onClick={() => setUrl(e.u)}>{e.t}, {e.c}</button>)}
      </form>
      <div aria-live="polite">
        {state && !state.ok && <p className="notice error" style={{ marginTop: 20 }}>{state.error}.</p>}
        {v && (
          <div className="verdict" key={v.url}>
            <span className="row"><ReplyMark level={v.level} label={false} /><b>{v.line}</b></span>
            <h3>{v.headline}</h3>
            <p><a href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a>, {v.company}</p>
            {v.ahead != null && <Queue n={v.ahead} />}
            <table className="sheet"><tbody>
              {v.facts.map((f, i) => <tr key={i}><td>{f.name}</td><td className={f.good === true ? "good" : f.good === false ? "poor" : ""}>{f.text}</td></tr>)}
              {v.skills.length > 0 && <tr><td>Просять</td><td>{v.skills.join(", ")}</td></tr>}
            </tbody></table>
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
    <div className="proof">
      <div className="paper-doc">
        <h3>Резюме, приклад</h3>
        {CV.map((l, i) => <p key={i}><span className={`src ${on === i ? "on" : ""}`}>{l}</span></p>)}
      </div>
      <div className="paper-doc">
        <h3>Відгук на вакансію Python Developer</h3>
        <p>{LETTER.map((l, i) => l.from == null ? <span key={i}>{l.text} </span>
          : <span key={i}><span role="button" tabIndex={0} className={`claim ${on === l.from ? "on" : ""}`} onPointerEnter={() => setOn(l.from!)} onFocus={() => setOn(l.from!)} onClick={() => setOn(l.from!)}>{l.text}</span> </span>)}</p>
        <p className="small muted" style={{ marginTop: 22 }}>Викреслено: <span className="struck">маю досвід із Kubernetes</span>. Вакансія це просить, але в резюме такого немає.</p>
      </div>
    </div>
  );
}

/** A quiet version of the first picture for the login pages. */
export function Backdrop({ spots }: { spots: Pick<Spot, "id" | "l">[] }) {
  const draw = useMemo(() => waffle(spots, 460, false), [spots]);
  return <Dots draw={draw} scatter={300} minHeight={300} label="Відкриті вакансії зараз. Зеленим ті, де рекрутер відповідає активно" />;
}
