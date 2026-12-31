"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { plural } from "@air/core/src/text";
import { addFactNow, confirmFactsNow, editFactNow, removeFactNow, uploadCv } from "@/app/actions";
import { Icon } from "./icons";
import { useToast } from "./toast";

const Send = () => { const { pending } = useFormStatus(); return <button className="btn big" disabled={pending}>{pending ? "Відкриваємо…" : "Прочитати резюме"}</button>; };

/** The whole yellow sheet takes the file: drop it anywhere or pick it. */
export function Upload({ title, children }: { title: string; children: React.ReactNode }) {
  const [file, setFile] = useState<File | null>(null), [over, setOver] = useState(false), [ok, setOk] = useState(false), [paste, setPaste] = useState(false), input = useRef<HTMLInputElement>(null), toast = useToast();
  const take = (f?: File) => {
    if (!f) return;
    setPaste(false);
    if (f.size > 8 * 1024 * 1024) return toast("Файл завеликий, максимум 8 МБ.", { bad: true });
    if (!/\.(pdf|docx|txt)$/i.test(f.name)) return toast("Підійде PDF, DOCX або TXT.", { bad: true });
    const d = new DataTransfer(); d.items.add(f); input.current!.files = d.files; setFile(f);
  };
  return (
    <form action={uploadCv} className={`drop ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
      <h1>{title}</h1>
      <div className="lead">{children}</div>
      <input ref={input} id="cv" name="cv" type="file" accept=".pdf,.docx,.txt" className="vh" aria-label="Файл резюме" onChange={(e) => take(e.target.files?.[0])} />
      {paste ? <div className="paste"><textarea name="text" rows={9} required minLength={200} maxLength={60000} aria-label="Текст резюме" placeholder="Встав сюди текст резюме: де працюєш, що робиш, які результати й навички" autoFocus /><button type="button" className="link" onClick={() => setPaste(false)}>Краще файлом</button></div>
        : file ? <p className="picked"><Icon name="cv" />{file.name}<button type="button" className="link small" onClick={() => input.current?.click()}>інший</button></p>
          : <div className="row pick"><button type="button" className="btn" onClick={() => input.current?.click()}><Icon name="file" />Обрати файл</button><button type="button" className="btn ghost" onClick={() => setPaste(true)}>Вставити текст</button><span className="only-mouse">або перетягни файл сюди</span></div>}
      {!paste && <p className="small" style={{ margin: "14px 0 0" }}>PDF, DOCX або TXT, до 8 МБ. Телефон, адресу й дату народження можна прибрати: нам вони не потрібні.</p>}
      <label className="inline" style={{ maxWidth: "58ch", marginTop: 20 }}><input type="checkbox" name="consent" required checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>Погоджуюся, що моє резюме обробить модель Claude, щоб виписати з нього досвід і навички. <a href="/privacy" target="_blank">Як ми бережемо дані</a></span></label>
      {(file || paste) && <div style={{ marginTop: 20 }}><Send /></div>}
    </form>
  );
}

/** The CV itself, with the skills we already see drawn over with a marker. */
export function Reading({ text, spans, since, names }: { text: string; spans: { key: string; start: number; end: number }[]; since: string; names: string[] }) {
  const router = useRouter(), [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const a = setInterval(() => setNow(Date.now()), 1000), b = setInterval(() => { if (!document.hidden) router.refresh(); }, 3500); return () => { clearInterval(a); clearInterval(b); }; }, [router]);
  useEffect(() => { scrollTo(0, 0); }, []);
  const secs = now ? Math.max(0, Math.round((now - Date.parse(since)) / 1000)) : 0;
  return (
    <div>
      <p role="status"><b>Читаємо детально.</b> <span className="muted">{secs > 0 && `Минуло ${secs >= 60 ? `${Math.floor(secs / 60)} хв ` : ""}${secs % 60} с. `}Зазвичай це кілька хвилин. Сторінку можна закрити, усе збережеться.</span></p>
      <p>{names.length > 0 ? <>Уже бачимо {names.length} {plural(names.length, "навичку", "навички", "навичок")}: {names.join(", ")}.</> : "Тепер виписуємо досвід, результати і навички."}</p>
      <Marked text={text} spans={spans} />
    </div>
  );
}

function Marked({ text, spans }: { text: string; spans: { key: string; start: number; end: number }[] }) {
  const parts = useMemo(() => {
    const out: React.ReactNode[] = []; let at = 0;
    spans.forEach((s, i) => { out.push(text.slice(at, s.start), <mark key={i} style={{ animationDelay: `${300 + i * 90}ms` }}>{text.slice(s.start, s.end)}</mark>); at = s.end; });
    out.push(text.slice(at));
    return out;
  }, [text, spans]);
  return <div className="cvtext" tabIndex={0} aria-label="Текст резюме">{parts}</div>;
}

export interface FactRow { id: string; kind: string; text: string; quote: string | null; confirmed: boolean; own: boolean; doubt: "quote" | "number" | null }
const BLOCKS: [string, string, string][] = [["role", "Досвід", "Де і ким працюєш"], ["achievement", "Результати", "Що вийшло завдяки тобі"], ["project", "Проєкти", ""], ["skill", "Навички", ""], ["education", "Освіта", ""], ["certification", "Сертифікати", ""]];
const DOUBT = { quote: "Цієї цитати немає в резюме дослівно. Перевір уважно.", number: "Числа з цього факту немає в резюме. Перевір уважно." };

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
/** Finds the quote in the original text even when line breaks differ. */
function locate(text: string, quote: string | null): [number, number] | null {
  if (!quote) return null;
  const words = flat(quote).split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const m = text.match(new RegExp(words.join("\\s+"), "i"));
  return m?.index != null ? [m.index, m.index + m[0].length] : null;
}

export function Facts({ facts, text, first }: { facts: FactRow[]; text: string; first: boolean }) {
  const [list, setList] = useState(facts), [on, setOn] = useState<string | null>(null), [edit, setEdit] = useState<string | null>(null), [draft, setDraft] = useState(""), [add, setAdd] = useState<false | "fact" | "link">(false), [all, setAll] = useState(!first);
  const [, start] = useTransition(), toast = useToast(), router = useRouter(), hot = useRef<HTMLElement>(null);
  useEffect(() => setList(facts), [facts]);
  const cur = list.find((f) => f.id === on), at = useMemo(() => locate(text, cur?.quote ?? null), [text, cur?.quote]);
  useEffect(() => { const el = hot.current, box = el?.parentElement; if (el && box) box.scrollTo({ top: el.offsetTop - box.clientHeight / 3, behavior: "smooth" }); }, [at]);
  const confirm = (ids: string[], yes: boolean) => {
    const before = list; setList(list.map((f) => (ids.includes(f.id) ? { ...f, confirmed: yes } : f)));
    start(async () => { try { await confirmFactsNow(ids, yes); } catch { setList(before); toast("Не вдалося зберегти. Перевір інтернет.", { bad: true }); } });
  };
  const save = async (id: string) => {
    if (draft.trim().length < 5) return toast("Опиши факт хоча б кількома словами.", { bad: true });
    setEdit(null); setList(list.map((f) => (f.id === id ? { ...f, text: draft.trim(), confirmed: true, doubt: null, own: true } : f)));
    if (!(await editFactNow(id, draft))) toast("Не вдалося зберегти зміни.", { bad: true });
  };
  const yes = list.filter((f) => f.confirmed).length, sus = list.filter((f) => f.doubt && !f.confirmed).length;
  return (<>
    {!all && <OneByOne facts={BLOCKS.flatMap(([k]) => list.filter((f) => f.kind === k))} say={(id, v) => confirm([id], v)} fix={async (id, t) => { setList(list.map((f) => (f.id === id ? { ...f, text: t, confirmed: true, doubt: null, own: true } : f))); if (!(await editFactNow(id, t))) toast("Не вдалося зберегти зміни.", { bad: true }); }} list={() => setAll(true)} done={() => router.push("/app/report")} />}
    <div className={`read ${all ? "" : "later"}`}>
      <div className="cvtext" tabIndex={0} aria-label="Текст резюме">{at ? <>{text.slice(0, at[0])}<mark className="hot" ref={hot}>{text.slice(at[0], at[1])}</mark>{text.slice(at[1])}</> : text}</div>
      <div id="facts">
        {sus > 0 && <p className="notice">{sus} {plural(sus, "факт потребує", "факти потребують", "фактів потребують")} уваги: ми не змогли звірити {plural(sus, "його", "їх", "їх")} з текстом. Без твого підтвердження {plural(sus, "він нікуди не піде", "вони нікуди не підуть", "вони нікуди не підуть")}.</p>}
        {BLOCKS.map(([kind, name, hint]) => {
          const rows = list.filter((f) => f.kind === kind), sure = rows.filter((f) => !f.confirmed && !f.doubt);
          return rows.length > 0 && (
            <section key={kind} aria-label={name}>
              <div className="block-h"><div><h2>{name}</h2>{hint && <span className="muted small">{hint}</span>}</div>
                {sure.length > 0 ? <button className="btn ghost sm" onClick={() => confirm(sure.map((f) => f.id), true)}>Усе правда</button> : <span className="tag ok">перевірено</span>}</div>
              {rows.map((f) => edit === f.id ? (
                <div key={f.id} className="fact on" style={{ display: "block" }}>
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={600} aria-label="Виправити факт" autoFocus />
                  <div className="row" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => save(f.id)}>Зберегти</button><button className="btn quiet sm" onClick={() => setEdit(null)}>Скасувати</button></div>
                </div>
              ) : (
                <div key={f.id} className={`fact ${on === f.id ? "on" : ""}`} onPointerEnter={() => setOn(f.id)} onFocus={() => setOn(f.id)}>
                  <label className="tick"><input type="checkbox" name="fact" aria-labelledby={`f-${f.id}`} checked={f.confirmed} onChange={(e) => confirm([f.id], e.target.checked)} /></label>
                  <p id={`f-${f.id}`} onClick={() => setOn(f.id)}>{f.text}</p>
                  <span className="tools2">
                    <button className="btn quiet sm icon" aria-label={`Виправити: ${f.text.slice(0, 40)}`} onClick={() => { setDraft(f.text); setEdit(f.id); }}><Icon name="edit" size={18} /></button>
                    {f.own && !f.quote && <button className="btn quiet sm icon" aria-label={`Видалити: ${f.text.slice(0, 40)}`} onClick={() => { setList(list.filter((x) => x.id !== f.id)); void removeFactNow(f.id); toast("Факт видалено", { undo: () => { void addFactNow(f.kind, f.text); } }); }}><Icon name="close" size={17} /></button>}
                  </span>
                  {f.doubt && !f.confirmed && <span className="doubt"><span className="tag warn">перевір</span> {DOUBT[f.doubt]}</span>}
                </div>
              ))}
            </section>
          );
        })}
        {add ? (
          <form className="fact on" style={{ display: "block", marginTop: 20 }} onSubmit={async (e) => {
            e.preventDefault(); const fd = new FormData(e.currentTarget), t = String(fd.get("text"));
            if (t.trim().length < 5) return toast("Опиши факт хоча б кількома словами.", { bad: true });
            setAdd(false); if (!(await addFactNow(String(fd.get("kind")), t))) toast("Не вдалося додати факт.", { bad: true });
          }}>
            <label htmlFor="kind" style={{ marginTop: 0 }}>Що додаємо</label><select id="kind" name="kind" defaultValue={add === "link" ? "project" : "achievement"}><option value="achievement">Результат</option><option value="project">Проєкт</option><option value="role">Досвід</option><option value="education">Освіту</option><option value="certification">Сертифікат</option></select>
            <label htmlFor="new-fact">{add === "link" ? "Посилання і що там подивитися" : "Одним реченням, з цифрою, якщо є"}</label><textarea id="new-fact" name="text" rows={3} maxLength={600} defaultValue={add === "link" ? "Портфоліо: https://" : ""} placeholder="Перевела команду на GitHub Actions, реліз скоротився з 40 до 12 хвилин" autoFocus />
            <div className="row" style={{ marginTop: 8 }}><button className="btn sm">Додати</button><button type="button" className="btn quiet sm" onClick={() => setAdd(false)}>Скасувати</button></div>
          </form>
        ) : <p className="row" style={{ marginTop: 20 }}><button className="btn ghost sm" onClick={() => setAdd("fact")}>Додати те, чого немає в резюме</button><button className="btn quiet sm" onClick={() => setAdd("link")}>Додати портфоліо</button></p>}
        {first && (
          <div className="stick">
            <button className="btn" disabled={!yes} style={yes ? undefined : { cursor: "not-allowed" }} onClick={() => router.push("/app/report")}>Показати мій ринок</button>
            <span className="muted small">{yes ? `Підтверджено ${yes} з ${list.length}. Решту можна потім.` : "Підтвердь хоча б один факт."}</span>
          </div>
        )}
      </div>
    </div>
  </>);
}

/** On a phone: one fact, two buttons. Nothing to aim at and nothing to scroll. */
function OneByOne({ facts, say, fix, list, done }: { facts: FactRow[]; say: (id: string, yes: boolean) => void; fix: (id: string, text: string) => void; list: () => void; done: () => void }) {
  const [ids] = useState(() => facts.map((f) => f.id)), [i, setI] = useState(() => Math.max(0, facts.findIndex((f) => !f.confirmed))), [draft, setDraft] = useState<string | null>(null);
  const f = facts.find((x) => x.id === ids[i]), yes = facts.filter((x) => x.confirmed).length;
  const next = () => { setDraft(null); setI(i + 1); };
  if (!f) return (
    <div className="one"><div className="one-card"><h2>{yes ? `Підтверджено ${yes} з ${facts.length}` : "Жодного факту не підтверджено"}</h2><p>{yes ? "На них спиратиметься кожен твій відгук. Додати або виправити можна будь-коли у профілі." : "Без жодного факту відгук не скласти. Переглянь ще раз або виправ неточні."}</p>
      <button className="link" onClick={yes ? list : () => setI(0)}>{yes ? "Переглянути списком" : "Почати спочатку"}</button></div>
      <div className="jobbar"><button className="btn" disabled={!yes} onClick={done}>Показати мій ринок</button></div></div>
  );
  const kind = BLOCKS.find(([k]) => k === f.kind)?.[1];
  return (
    <div className="one">
      <div className="between small"><span className="muted">{i + 1} з {ids.length}</span><button className="link" onClick={list}>Показати всі списком</button></div>
      <progress max={ids.length} value={i} aria-label="Перевірено фактів" />
      <div className="one-card" key={f.id}>
        <p className="muted small">{kind}</p>
        {draft == null ? <h2>{f.text}</h2> : <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} maxLength={600} aria-label="Виправити факт" autoFocus />}
        {f.doubt && draft == null && <p className="notice">{DOUBT[f.doubt]}</p>}
        {f.quote && draft == null && <p className="quote">У резюме: «{f.quote}»</p>}
        {draft == null && <div className="row">{i > 0 && <button className="btn quiet sm" onClick={() => setI(i - 1)}><Icon name="back" size={18} />Назад</button>}<button className="btn quiet sm" onClick={() => setDraft(f.text)}><Icon name="edit" size={18} />Виправити</button></div>}
      </div>
      <div className="jobbar">{draft == null
        ? <><button className="btn ghost" onClick={() => { if (f.confirmed) say(f.id, false); next(); }}>Неправда</button><button className="btn" onClick={() => { say(f.id, true); next(); }}>Правда</button></>
        : <><button className="btn ghost" onClick={() => setDraft(null)}>Скасувати</button><button className="btn" disabled={draft.trim().length < 5} onClick={() => { fix(f.id, draft.trim()); next(); }}>Зберегти</button></>}</div>
    </div>
  );
}
