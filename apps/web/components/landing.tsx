"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { check } from "@/app/actions";
import type { Verdict } from "@/lib/check";
import { Submit } from "./client";
import { ReplyMark } from "./reply";
import { Cat, Door } from "./scene";
import { msg } from "@air/core/src/i18n/t";
import { useT } from "@/components/i18n";

/** Everybody who already stands at this door, and you at the end of the line. */
function Queue({ n }: { n: number }) {
  const t = useT();
  return (
    <div className="queue" aria-hidden="true">
      {Array.from({ length: Math.min(n, 60) }, (_, i) => <i key={i} />)}{n > 60 && <span className="small">{t("and {n} more", { n: n - 60 })}</span>}<i className="you" />
    </div>
  );
}

export function CheckVacancy({ examples, sample, guest }: { examples: { t: string; c: string; u: string }[]; sample: Verdict | null; guest: boolean }) {
  const t = useT();
  const [state, action] = useActionState(check, null);
  const [url, setUrl] = useState(""), answer = useRef<HTMLDivElement>(null);
  // On a phone the answer opens below the fold, where nobody would look for it.
  useEffect(() => { if (state && innerWidth <= 860) answer.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [state]);
  const v = state?.ok ? state.v : state ? null : sample, mine = !!v?.id && (guest ? `/register?job=${encodeURIComponent(v.id)}` : `/app/jobs/${encodeURIComponent(v.id)}`);
  return (
    <div className="intercom">
      <i className="grille" aria-hidden="true" /><i className={`lamp l${v?.level ?? 0}`} aria-hidden="true" />
      <form action={action}>
        <label htmlFor="vacancy">{t("Link to a job")}</label>
        <div className="ask">
          <input id="vacancy" name="url" type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="jobs.lever.co/…" autoComplete="off" required />
          <Submit busy={t("Ringing…")}>{t("Ring")}</Submit>
        </div>
      </form>
      <form action={action} className="bells">
        <span>{t("Or press a bell that is already there:")}</span>
        {examples.map((e) => <button key={e.u} name="url" value={e.u} onClick={() => setUrl(e.u)}><i aria-hidden="true" />{e.t}, {e.c}</button>)}
      </form>
      <div aria-live="polite" ref={answer} className="screen">
        {state && !state.ok && <p className="oops">{state.error}.</p>}
        {v && (
          <div className="verdict" key={v.url}>
            {!state && <p className="small">{t("An example, a real job right now")}</p>}
            <span className="row"><ReplyMark level={v.level} label={false} /><b>{v.line}</b></span>
            <h3>{v.headline}</h3>
            <p><a href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a>, {v.company}</p>
            {v.ahead != null && <><Queue n={v.ahead} /><p className="small">{v.ahead ? t("{ahead, plural, one{# person has} other{# people have}} applied here in 30 days. The flag is you", { ahead: v.ahead }) : t("Nobody has knocked here in 30 days yet")}</p></>}
            <table className="sheet"><tbody>
              {v.facts.map((f, i) => <tr key={i}><td>{f.name}</td><td className={f.good === true ? "good" : f.good === false ? "poor" : ""}>{f.text}</td></tr>)}
              {v.skills.length > 0 && <tr><td>{t("They ask for")}</td><td>{v.skills.join(", ")}</td></tr>}
            </tbody></table>
            {mine ? <div className="row" style={{ marginTop: 18 }}><Link className="btn" href={mine}>{t("Do I fit?")}</Link>{guest && <span className="small">{t("We’ll compare it with your CV, free")}</span>}</div> : guest && <p style={{ marginTop: 18 }}><Link href={t.to("/register")}>{t("Find similar ones where I fit")}</Link></p>}
          </div>
        )}
      </div>
    </div>
  );
}

const CV = [
  msg("Python developer, 4 years of experience"),
  msg("Rewrote the product import on Celery and Redis: it takes 15 minutes instead of 2 hours"),
  msg("Built the REST API for orders on Django, 40,000 orders a month"),
  msg("Set up Docker for a team of 6"),
  msg("BSc in Applied Mathematics, 2020"),
];
const LETTER: { text: string; from?: number }[] = [
  { text: msg("Hello!") }, { text: msg("I’m a Python developer with four years of experience."), from: 0 },
  { text: msg("On my last project I cut the product import from 2 hours to 15 minutes by moving it to Celery and Redis."), from: 1 },
  { text: msg("The orders API I built on Django handles 40,000 orders a month."), from: 2 },
  { text: msg("Happy to go into detail on a call.") },
];

/** Point at a sentence and see the CV line it stands on. */
export function Proof() {
  const t = useT();
  const [on, setOn] = useState(1);
  return (
    <div className="desk">
      <div className="sheet-a4 cv">
        <h3>{t("CV, an example")}</h3>
        {CV.map((l, i) => <p key={i}><span className={`src ${on === i ? "on" : ""}`}>{t(l)}</span></p>)}
        <Cat pose="sleep" size={84} />
      </div>
      <div className="sheet-a4 letter">
        <h3>{t("Application for Python Developer")}</h3>
        <p>{LETTER.map((l, i) => l.from == null ? <span key={i}>{t(l.text)} </span>
          : <span key={i}><span role="button" tabIndex={0} className={`claim ${on === l.from ? "on" : ""}`} onPointerEnter={() => setOn(l.from!)} onFocus={() => setOn(l.from!)} onClick={() => setOn(l.from!)}>{t(l.text)}</span> </span>)}<span className="struck">{t("I have experience with Kubernetes.")}</span></p>
        <p className="red">{t("They ask for Kubernetes, and it isn’t in the CV. Crossing it out.")}</p>
      </div>
      <svg className="pencil" viewBox="0 0 230 26" width="230" aria-hidden="true"><path d="M0 13l30-9v18z" fill="#f0d2a4" /><path d="M0 13l10-3v6z" fill="#c8301f" /><path d="M30 4h168v18H30z" fill="#d23b28" /><path d="M30 10h168v6H30z" fill="#e85a45" /><path d="M198 4h10v18h-10z" fill="#c9cfdb" /><path d="M208 4h14q8 0 8 9t-8 9h-14z" fill="#f2a7a0" /></svg>
    </div>
  );
}

const DOORS: { note: string; name: string; answer: string }[] = [
  { note: msg("We’ll call you back"), name: msg("with the quilted cover"), answer: msg("Knock knock. Silence. The TV is on, but nobody comes to the door.") },
  { note: msg("Thank you for your interest in the role"), name: msg("of wood"), answer: msg("Knock knock. A standard reply slid out from under the door, and the lock clicked.") },
  { note: msg("Come in, it’s open"), name: msg("with light under it"), answer: msg("Knock knock. They opened! A cat called Offer was seen there too, but don’t quote us on that.") },
  { note: msg("The role is on hold. Back soon"), name: msg("of iron"), answer: msg("Knock knock. This note has been here since spring, and there’s one just like it underneath.") },
  { note: msg("Leave the test task at the door"), name: msg("painted green"), answer: msg("Knock knock. The test task is gone. Footsteps, walking away.") },
];
/** A stairwell where one can knock. Four doors stay shut, and that is the whole point. */
export function Stairwell() {
  const t = useT();
  const [at, setAt] = useState<{ i: number; n: number } | null>(null);
  return (
    <div className="stairs">
      <div className="doors">{DOORS.map((d, i) => (
        <button key={i} type="button" className={`door ${i === 2 ? "lit" : ""} ${at?.i === i ? "knocked" : ""}`} aria-label={t("Knock on the door {name}. The note on it says: {note}", { name: t(d.name), note: t(d.note) })} onClick={() => setAt({ i, n: (at?.n ?? 0) + 1 })}>
          <Door key={at?.i === i ? at.n : 0} kind={[0, 1, 4, 2, 3][i]!} />{i === 2 && <span className="inside"><Cat pose="front" size={64} /></span>}<span className="note">{t(d.note)}</span>
        </button>))}
      </div>
      <p className="heard" role="status">{at ? t(DOORS[at.i]!.answer) : t("Go on, knock on any of them.")}</p>
    </div>
  );
}

/** Somebody left the door open for you: the picture next to the login forms. */
export const Doorstep = ({ note }: { note: string }) => <aside aria-hidden="true"><div className="door lit knocked"><Door kind={4} /><span className="inside"><Cat pose="front" size={130} /></span></div><p>{note}</p></aside>;
