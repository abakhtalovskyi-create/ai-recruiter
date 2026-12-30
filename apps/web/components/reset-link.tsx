"use client";
import { useActionState } from "react";
import { resetLink } from "@/app/admin/actions";
import { CopyField, Submit } from "./client";

export function ResetLink({ user }: { user: string }) {
  const [link, action] = useActionState(resetLink, null);
  return (
    <form action={action}>
      <input type="hidden" name="user" value={user} />
      {link && (
        <>
          <label htmlFor="link">Посилання для користувача, діє добу і один раз</label>
          <textarea id="link" readOnly rows={3} value={link} />
          <div className="row" style={{ marginTop: 8 }}><CopyField target="link">Скопіювати</CopyField></div>
        </>
      )}
      {!link && <Submit className="btn ghost">Створити посилання для нового пароля</Submit>}
    </form>
  );
}
