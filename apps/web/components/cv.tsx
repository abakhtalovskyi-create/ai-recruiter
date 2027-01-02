"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { addFactNow, confirmFactsNow, editFactNow, removeFactNow, uploadCv } from "@/app/actions";
import { Icon } from "./icons";
import { useToast } from "./toast";
import { rich } from "@/lib/rich";
import { msg } from "@air/core/src/i18n/t";
import { useT } from "@/components/i18n";

const Send = () => {
  const t = useT(); const { pending } = useFormStatus(); return <button className="btn big" disabled={pending}>{pending ? t("Opening…") : t("Read my CV")}</button>; };

/** The whole yellow sheet takes the file: drop it anywhere or pick it. */
export function Upload({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useT();
  const [file, setFile] = useState<File | null>(null), [over, setOver] = useState(false), [ok, setOk] = useState(false), [paste, setPaste] = useState(false), input = useRef<HTMLInputElement>(null), toast = useToast();
  const take = (f?: File) => {
    if (!f) return;
    setPaste(false);
    if (f.size > 8 * 1024 * 1024) return toast(t("The file is too big, 8 MB at most."), { bad: true });
    if (!/\.(pdf|docx|txt)$/i.test(f.name)) return toast(t("PDF, DOCX or TXT will do."), { bad: true });
    const d = new DataTransfer(); d.items.add(f); input.current!.files = d.files; setFile(f);
  };
  return (
    <form action={uploadCv} className={`drop ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
      <h1>{title}</h1>
      <div className="lead">{children}</div>
      <input ref={input} id="cv" name="cv" type="file" accept=".pdf,.docx,.txt" className="vh" aria-label={t("CV file")} onChange={(e) => take(e.target.files?.[0])} />
      {paste ? <div className="paste"><textarea name="text" rows={9} required minLength={200} maxLength={60000} aria-label={t("CV text")} placeholder={t("Paste the text of your CV here: where you work, what you do, your results and skills")} autoFocus /><button type="button" className="link" onClick={() => setPaste(false)}>{t("I’d rather use a file")}</button></div>
        : file ? <p className="picked"><Icon name="cv" />{file.name}<button type="button" className="link small" onClick={() => input.current?.click()}>{t("another one")}</button></p>
          : <div className="row pick"><button type="button" className="btn" onClick={() => input.current?.click()}>{rich(t, "{icon}Choose a file", { icon: <Icon name="file" /> })}</button><button type="button" className="btn ghost" onClick={() => setPaste(true)}>{t("Paste the text")}</button><span className="only-mouse">{t("or drop the file here")}</span></div>}
      {!paste && <p className="small" style={{ margin: "14px 0 0" }}>{t("PDF, DOCX or TXT, up to 8 MB, in any language. You can remove your phone, address and date of birth: we don’t need them.")}</p>}
      <label className="inline" style={{ maxWidth: "58ch", marginTop: 20 }}><input type="checkbox" name="consent" required checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{rich(t, "I agree that the Claude model will process my CV to write out my experience and skills. <a>How we look after your data</a>", { a: (c) => <a href={t.to("/privacy")} target="_blank">{c}</a> })}</span></label>
      {(file || paste) && <div style={{ marginTop: 20 }}><Send /></div>}
    </form>
  );
}

/** The CV itself, with the skills we already see drawn over with a marker. */
export function Reading({ text, spans, since, names, off }: { /** No model is connected, so nobody knows how long the queue is. */ off?: boolean; text: string; spans: { key: string; start: number; end: number }[]; since: string; names: string[] }) {
  const t = useT();
  const router = useRouter(), [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const a = setInterval(() => setNow(Date.now()), 1000), b = setInterval(() => { if (!document.hidden) router.refresh(); }, 3500); return () => { clearInterval(a); clearInterval(b); }; }, [router]);
  useEffect(() => { scrollTo(0, 0); }, []);
  const secs = now ? Math.max(0, Math.round((now - Date.parse(since)) / 1000)) : 0;
  return (
    <div>
      {off ? <p role="status"><b>{t("Your CV is saved and waiting in line.")}</b> <span className="muted">{t("The AI that reads it is not connected right now, so we can’t say how long it will take. You can close the page: reading starts by itself as soon as the AI is back.")}</span></p>
        : <p role="status"><b>{t("Reading it properly.")}</b> <span className="muted">{t("{secs}It usually takes a few minutes. You can close the page, everything will be saved.", { secs: secs > 0 && t("{secs}{secs2} s so far. ", { secs: secs >= 60 ? t("{secs} min ", { secs: Math.floor(secs / 60) }) : "", secs2: secs % 60 }) })}</span></p>}
      <p>{names.length > 0 ? <>{t("We can already see {names} {names, plural, one{skill} other{skills}}: {names2}.", { names: names.length, names2: names.join(", ") })}</> : t("Now we’re writing out experience, results and skills.")}</p>
      <Marked text={text} spans={spans} />
    </div>
  );
}

function Marked({ text, spans }: { text: string; spans: { key: string; start: number; end: number }[] }) {
  const t = useT();
  const parts = useMemo(() => {
    const out: React.ReactNode[] = []; let at = 0;
    spans.forEach((s, i) => { out.push(text.slice(at, s.start), <mark key={i} style={{ animationDelay: `${300 + i * 90}ms` }}>{text.slice(s.start, s.end)}</mark>); at = s.end; });
    out.push(text.slice(at));
    return out;
  }, [text, spans]);
  return <div className="cvtext" tabIndex={0} aria-label={t("CV text")}>{parts}</div>;
}

export interface FactRow { id: string; kind: string; text: string; quote: string | null; confirmed: boolean; own: boolean; doubt: "quote" | "number" | null }
const BLOCKS: [string, string, string][] = [["role", msg("Experience"), msg("Where you work and as whom")], ["achievement", msg("Results"), msg("What worked out thanks to you")], ["project", msg("Projects"), ""], ["skill", msg("Skills"), ""], ["education", msg("Education"), ""], ["certification", msg("Certificates"), ""]];
const DOUBT = { quote: msg("This quote isn’t in the CV word for word. Check it carefully."), number: msg("The number in this fact isn’t in the CV. Check it carefully.") };

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
/** Finds the quote in the original text even when line breaks differ. */
function locate(text: string, quote: string | null): [number, number] | null {
  if (!quote) return null;
  const words = flat(quote).split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const m = text.match(new RegExp(words.join("\\s+"), "i"));
  return m?.index != null ? [m.index, m.index + m[0].length] : null;
}

export function Facts({ facts, text, first }: { facts: FactRow[]; text: string; first: boolean }) {
  const t = useT();
  const [list, setList] = useState(facts), [on, setOn] = useState<string | null>(null), [edit, setEdit] = useState<string | null>(null), [draft, setDraft] = useState(""), [add, setAdd] = useState<false | "fact" | "link">(false), [all, setAll] = useState(!first);
  const [, start] = useTransition(), toast = useToast(), router = useRouter(), hot = useRef<HTMLElement>(null);
  useEffect(() => setList(facts), [facts]);
  const cur = list.find((f) => f.id === on), at = useMemo(() => locate(text, cur?.quote ?? null), [text, cur?.quote]);
  useEffect(() => { const el = hot.current, box = el?.parentElement; if (el && box) box.scrollTo({ top: el.offsetTop - box.clientHeight / 3, behavior: "smooth" }); }, [at]);
  const confirm = (ids: string[], yes: boolean) => {
    const before = list; setList(list.map((f) => (ids.includes(f.id) ? { ...f, confirmed: yes } : f)));
    start(async () => { try { await confirmFactsNow(ids, yes); } catch { setList(before); toast(t("We couldn’t save it. Check your internet connection."), { bad: true }); } });
  };
  const save = async (id: string) => {
    if (draft.trim().length < 5) return toast(t("Describe the fact in at least a few words."), { bad: true });
    setEdit(null); setList(list.map((f) => (f.id === id ? { ...f, text: draft.trim(), confirmed: true, doubt: null, own: true } : f)));
    if (!(await editFactNow(id, draft))) toast(t("We couldn’t save the changes."), { bad: true });
  };
  const yes = list.filter((f) => f.confirmed).length, sus = list.filter((f) => f.doubt && !f.confirmed).length;
  return (<>
    {!all && <OneByOne facts={BLOCKS.flatMap(([k]) => list.filter((f) => f.kind === k))} say={(id, v) => confirm([id], v)} fix={async (id, text) => { setList(list.map((f) => (f.id === id ? { ...f, text, confirmed: true, doubt: null, own: true } : f))); if (!(await editFactNow(id, text))) toast(t("We couldn’t save the changes."), { bad: true }); }} list={() => setAll(true)} done={() => router.push("/app/report")} />}
    <div className={`read ${all ? "" : "later"}`}>
      <div className="cvtext" tabIndex={0} aria-label={t("CV text")}>{at ? <>{text.slice(0, at[0])}<mark className="hot" ref={hot}>{text.slice(at[0], at[1])}</mark>{text.slice(at[1])}</> : text}</div>
      <div id="facts">
        {sus > 0 && <p className="notice">{t("{sus} {sus, plural, one{fact needs} other{facts need}} a look: we couldn’t match {sus, plural, one{it} other{them}} with the text. Without your confirmation {sus, plural, one{it won’t go} other{they won’t go}} anywhere.", { sus })}</p>}
        {BLOCKS.map(([kind, name, hint]) => {
          const rows = list.filter((f) => f.kind === kind), sure = rows.filter((f) => !f.confirmed && !f.doubt);
          return rows.length > 0 && (
            <section key={kind} aria-label={t(name)}>
              <div className="block-h"><div><h2>{t(name)}</h2>{hint && <span className="muted small">{t(hint)}</span>}</div>
                {sure.length > 0 ? <button className="btn ghost sm" onClick={() => confirm(sure.map((f) => f.id), true)}>{t("All true")}</button> : <span className="tag ok">{t("checked")}</span>}</div>
              {rows.map((f) => edit === f.id ? (
                <div key={f.id} className="fact on" style={{ display: "block" }}>
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={600} aria-label={t("Correct the fact")} autoFocus />
                  <div className="row" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => save(f.id)}>{t("Save")}</button><button className="btn quiet sm" onClick={() => setEdit(null)}>{t("Cancel")}</button></div>
                </div>
              ) : (
                <div key={f.id} className={`fact ${on === f.id ? "on" : ""}`} onPointerEnter={() => setOn(f.id)} onFocus={() => setOn(f.id)}>
                  <label className="tick"><input type="checkbox" name="fact" aria-labelledby={`f-${f.id}`} checked={f.confirmed} onChange={(e) => confirm([f.id], e.target.checked)} /></label>
                  <p id={`f-${f.id}`} onClick={() => setOn(f.id)}>{f.text}</p>
                  <span className="tools2">
                    <button className="btn quiet sm icon" aria-label={t("Correct: {text}", { text: f.text.slice(0, 40) })} onClick={() => { setDraft(f.text); setEdit(f.id); }}><Icon name="edit" size={18} /></button>
                    {f.own && !f.quote && <button className="btn quiet sm icon" aria-label={t("Delete: {text}", { text: f.text.slice(0, 40) })} onClick={() => { setList(list.filter((x) => x.id !== f.id)); void removeFactNow(f.id); toast(t("Fact deleted"), { undo: () => { void addFactNow(f.kind, f.text); } }); }}><Icon name="close" size={17} /></button>}
                  </span>
                  {f.doubt && !f.confirmed && <span className="doubt"><span className="tag warn">{t("check it")}</span> {t(DOUBT[f.doubt])}</span>}
                </div>
              ))}
            </section>
          );
        })}
        {add ? (
          <form className="fact on" style={{ display: "block", marginTop: 20 }} onSubmit={async (e) => {
            e.preventDefault(); const fd = new FormData(e.currentTarget), text = String(fd.get("text"));
            if (text.trim().length < 5) return toast(t("Describe the fact in at least a few words."), { bad: true });
            setAdd(false); if (!(await addFactNow(String(fd.get("kind")), text))) toast(t("We couldn’t add the fact."), { bad: true });
          }}>
            <label htmlFor="kind" style={{ marginTop: 0 }}>{t("What are we adding")}</label><select id="kind" name="kind" defaultValue={add === "link" ? "project" : "achievement"}><option value="achievement">{t("Result")}</option><option value="project">{t("Project")}</option><option value="role">{t("Experience")}</option><option value="education">{t("Education##add")}</option><option value="certification">{t("Certificate")}</option></select>
            <label htmlFor="new-fact">{add === "link" ? t("A link and what to look at there") : t("In one sentence, with a number if there is one")}</label><textarea id="new-fact" name="text" rows={3} maxLength={600} defaultValue={add === "link" ? t("Portfolio: https://") : ""} placeholder={t("Moved the team to GitHub Actions, a release now takes 12 minutes instead of 40")} autoFocus />
            <div className="row" style={{ marginTop: 8 }}><button className="btn sm">{t("Add")}</button><button type="button" className="btn quiet sm" onClick={() => setAdd(false)}>{t("Cancel")}</button></div>
          </form>
        ) : <p className="row" style={{ marginTop: 20 }}><button className="btn ghost sm" onClick={() => setAdd("fact")}>{t("Add what isn’t in the CV")}</button><button className="btn quiet sm" onClick={() => setAdd("link")}>{t("Add a portfolio")}</button></p>}
        {first && (
          <div className="stick">
            <button className="btn" disabled={!yes} style={yes ? undefined : { cursor: "not-allowed" }} onClick={() => router.push("/app/report")}>{t("Show my market")}</button>
            <span className="muted small">{yes ? t("{yes} of {list} confirmed. The rest can wait.", { yes, list: list.length }) : t("Confirm at least one fact.")}</span>
          </div>
        )}
      </div>
    </div>
  </>);
}

/** On a phone: one fact, two buttons. Nothing to aim at and nothing to scroll. */
function OneByOne({ facts, say, fix, list, done }: { facts: FactRow[]; say: (id: string, yes: boolean) => void; fix: (id: string, text: string) => void; list: () => void; done: () => void }) {
  const t = useT();
  const [ids] = useState(() => facts.map((f) => f.id)), [i, setI] = useState(() => Math.max(0, facts.findIndex((f) => !f.confirmed))), [draft, setDraft] = useState<string | null>(null);
  const f = facts.find((x) => x.id === ids[i]), yes = facts.filter((x) => x.confirmed).length;
  const next = () => { setDraft(null); setI(i + 1); };
  if (!f) return (
    <div className="one"><div className="one-card"><h2>{yes ? t("{yes} of {facts} confirmed", { yes, facts: facts.length }) : t("No fact is confirmed")}</h2><p>{yes ? t("Every letter of yours will stand on them. You can add or correct facts in your profile at any time.") : t("A letter can’t be written without a single fact. Look through them again or correct the wrong ones.")}</p>
      <button className="link" onClick={yes ? list : () => setI(0)}>{yes ? t("Look through the list") : t("Start over")}</button></div>
      <div className="jobbar"><button className="btn" disabled={!yes} onClick={done}>{t("Show my market")}</button></div></div>
  );
  const kind = BLOCKS.find(([k]) => k === f.kind)?.[1];
  return (
    <div className="one">
      <div className="between small"><span className="muted">{t("{i} of {ids}", { i: i + 1, ids: ids.length })}</span><button className="link" onClick={list}>{t("Show them all as a list")}</button></div>
      <progress max={ids.length} value={i} aria-label={t("Facts checked")} />
      <div className="one-card" key={f.id}>
        <p className="muted small">{kind && t(kind)}</p>
        {draft == null ? <h2>{f.text}</h2> : <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} maxLength={600} aria-label={t("Correct the fact")} autoFocus />}
        {f.doubt && draft == null && <p className="notice">{t(DOUBT[f.doubt])}</p>}
        {f.quote && draft == null && <p className="quote">{t("In the CV: “{quote}”", { quote: f.quote })}</p>}
        {draft == null && <div className="row">{i > 0 && <button className="btn quiet sm" onClick={() => setI(i - 1)}>{rich(t, "{icon}Back", { icon: <Icon name="back" size={18} /> })}</button>}<button className="btn quiet sm" onClick={() => setDraft(f.text)}>{rich(t, "{icon}Correct", { icon: <Icon name="edit" size={18} /> })}</button></div>}
      </div>
      <div className="jobbar">{draft == null
        ? <><button className="btn ghost" onClick={() => { if (f.confirmed) say(f.id, false); next(); }}>{t("Not true")}</button><button className="btn" onClick={() => { say(f.id, true); next(); }}>{t("True")}</button></>
        : <><button className="btn ghost" onClick={() => setDraft(null)}>{t("Cancel")}</button><button className="btn" disabled={draft.trim().length < 5} onClick={() => { fix(f.id, draft.trim()); next(); }}>{t("Save")}</button></>}</div>
    </div>
  );
}
