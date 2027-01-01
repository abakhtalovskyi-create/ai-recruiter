"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { type FormState, forgot, signIn, signUp } from "@/app/actions";
import { errorText } from "@/lib/errors";
import { Submit } from "./client";
import { rich } from "@/lib/rich";
import { useT } from "@/components/i18n";

const Problem = ({ s }: { s: FormState }) => { const t = useT(); return (s?.error ? <p className="notice error" role="alert">{errorText(t, s.error)}{s.error === "taken" && <>{rich(t, "<a>Log in</a> or <a2>get a new password</a2>.", { a: (c) => <Link href={t.to("/login")}>{c}</Link>, a2: (c) => <Link href={t.to("/forgot")}>{c}</Link> })}</>}</p> : null); };

/** A password one can look at: typing it blind on a phone is where people give up. */
export function Password({ name = "password", label, fresh }: { name?: string; label: string; fresh?: boolean }) {
  const t = useT();
  const [see, setSee] = useState(false);
  return (
    <>
      <label htmlFor={name}>{label}</label>
      <div className="pass"><input id={name} name={name} type={see ? "text" : "password"} required {...(fresh && { minLength: 8, maxLength: 200, "aria-describedby": "pw" })} autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <button type="button" className="link" aria-pressed={see} onClick={() => setSee(!see)}>{see ? t("Hide") : t("Show")}</button></div>
      {fresh && <p id="pw" className="hint">{t("At least 8 characters.")}</p>}
    </>
  );
}
const Email = ({ s }: { s: FormState }) => { const t = useT(); return <><label htmlFor="email">{t("Email")}</label><input key={s?.email} id="email" name="email" type="email" inputMode="email" required autoComplete="email" autoCapitalize="none" defaultValue={s?.email} /></>; };

export function SignIn() {
  const t = useT();
  const [s, act] = useActionState(signIn, null);
  return <><Problem s={s} /><form action={act}><Email s={s} /><Password label={t("Password")} /><p className="r" style={{ margin: "10px 0 0" }}><Link href={t.to("/forgot")}>{t("Forgot your password?")}</Link></p><Submit busy={t("Logging in…")}>{t("Log in")}</Submit></form></>;
}
export function SignUp({ job }: { job?: string }) {
  const t = useT();
  const [s, act] = useActionState(signUp, null);
  return <><Problem s={s} /><form action={act}>{job && <input type="hidden" name="job" value={job} />}<Email s={s} /><Password label={t("Password")} fresh /><Submit busy={t("Creating…")}>{t("Sign up")}</Submit></form></>;
}
export function Forgot() {
  const t = useT();
  const [s, act] = useActionState(forgot, null);
  if (s?.done) return <p className="notice ok" role="status">{t("If there is an account for {email}, a letter with a link is on its way. Check the spam folder too. The link works for one day.", { email: s.email ?? "" })}</p>;
  return <><Problem s={s} /><form action={act}><Email s={s} /><Submit busy={t("Sending…")}>{t("Send the link")}</Submit></form></>;
}
