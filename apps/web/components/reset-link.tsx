"use client";
import { useActionState } from "react";
import { resetLink } from "@/app/admin/actions";
import { CopyField, Submit } from "./client";
import { useT } from "@/components/i18n";

export function ResetLink({ user }: { user: string }) {
  const t = useT();
  const [link, action] = useActionState(resetLink, null);
  return (
    <form action={action}>
      <input type="hidden" name="user" value={user} />
      {link && (
        <>
          <label htmlFor="link">{t("A link for the user, good for one day and only once")}</label>
          <textarea id="link" readOnly rows={3} value={link} />
          <div className="row" style={{ marginTop: 8 }}><CopyField target="link">{t("Copy")}</CopyField></div>
        </>
      )}
      {!link && <Submit className="btn ghost sm">{t("Create a link")}</Submit>}
    </form>
  );
}
