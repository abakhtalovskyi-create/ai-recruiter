"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { type FormState, forgot, signIn, signUp } from "@/app/actions";
import { errorText } from "@/lib/errors";
import { Submit } from "./client";

const Problem = ({ s }: { s: FormState }) => (s?.error ? <p className="notice error" role="alert">{errorText(s.error)}{s.error === "taken" && <> <Link href="/login">Увійти</Link> або <Link href="/forgot">згадати пароль</Link>.</>}</p> : null);

/** A password one can look at: typing it blind on a phone is where people give up. */
export function Password({ name = "password", label, fresh }: { name?: string; label: string; fresh?: boolean }) {
  const [see, setSee] = useState(false);
  return (
    <>
      <label htmlFor={name}>{label}</label>
      <div className="pass"><input id={name} name={name} type={see ? "text" : "password"} required {...(fresh && { minLength: 8, maxLength: 200, "aria-describedby": "pw" })} autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <button type="button" className="link" aria-pressed={see} onClick={() => setSee(!see)}>{see ? "Сховати" : "Показати"}</button></div>
      {fresh && <p id="pw" className="hint">Щонайменше 8 символів.</p>}
    </>
  );
}
const Email = ({ s }: { s: FormState }) => <><label htmlFor="email">Пошта</label><input key={s?.email} id="email" name="email" type="email" inputMode="email" required autoComplete="email" autoCapitalize="none" defaultValue={s?.email} /></>;

export function SignIn() {
  const [s, act] = useActionState(signIn, null);
  return <><Problem s={s} /><form action={act}><Email s={s} /><Password label="Пароль" /><p className="r" style={{ margin: "10px 0 0" }}><Link href="/forgot">Забули пароль?</Link></p><Submit busy="Входимо…">Увійти</Submit></form></>;
}
export function SignUp({ job }: { job?: string }) {
  const [s, act] = useActionState(signUp, null);
  return <><Problem s={s} /><form action={act}>{job && <input type="hidden" name="job" value={job} />}<Email s={s} /><Password label="Пароль" fresh /><Submit busy="Створюємо…">Зареєструватися</Submit></form></>;
}
export function Forgot() {
  const [s, act] = useActionState(forgot, null);
  if (s?.done) return <p className="notice ok" role="status">Якщо акаунт із поштою {s.email} існує, лист із посиланням уже в дорозі. Перевір і «Спам». Посилання працює добу.</p>;
  return <><Problem s={s} /><form action={act}><Email s={s} /><Submit busy="Надсилаємо…">Надіслати посилання</Submit></form></>;
}
