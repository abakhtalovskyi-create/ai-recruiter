import Link from "next/link";
import { notFound } from "next/navigation";
import type { CvExtraction } from "@air/core";
import { logAdmin } from "@air/db";
import { Submit } from "@/components/client";
import { Icon } from "@/components/icons";
import { Flash } from "@/components/toast";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { CV_STATUS, dayTime } from "@/lib/ui";
import { applyByHand, retry } from "../../actions";
import { getT } from "@/lib/i18n";

export default async function CvPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const t = await getT();
  const admin = await requireAdmin();
  const { id } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [c] = await sql<{ user_id: string; email: string; file_name: string; text: string | null; status: string; extraction: unknown; created_at: Date }[]>`
    select c.user_id, u.email, c.file_name, c.text, c.status, c.extraction, c.created_at from cv_uploads c join auth.users u on u.id = c.user_id where c.id = ${id}`;
  if (!c) notFound();
  await logAdmin(sql, admin.id, "cv_open", id); // the privacy page promises every opening is recorded
  const x = c.extraction as CvExtraction | null;
  return (
    <article>
      <Flash text={error && errorText(t, error)} bad />
      <div className="act"><Link className="btn quiet sm icon only-phone" href="/admin/cv" aria-label={t("To the list")}><Icon name="back" /></Link>
        {["failed", "parsed"].includes(c.status) && <form action={retry}><input type="hidden" name="cv" value={id} /><Submit className="btn sm">{t("Read again")}</Submit></form>}<Link className="btn ghost sm" href={`/admin/users/${c.user_id}`}>{t("To the person")}</Link><span className="sp" /><span className="muted small">{t("The view is written to the log")}</span></div>
      <h1 className="vh1">{c.file_name}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{c.email}, {dayTime(t, c.created_at)}, {t(CV_STATUS[c.status] ?? c.status)}</p>
      {x?.facts && <section className="part"><h2>{t("What was written out")}</h2><p className="muted">{x.headline}. {x.target_roles.join(", ")}.</p><div className="lines">{x.facts.map((f) => <div key={f.id} className="line" style={{ padding: "10px 0" }}><span>{f.text}</span></div>)}</div></section>}
      <section className="part"><h2>{t("File text")}</h2><pre className="cvtext" style={{ position: "static", fontFamily: "inherit", margin: "10px 0 0" }}>{c.text ?? t("There is no text.")}</pre></section>
      <section className="part">
        <details open={!!error}><summary><b>{t("Parse by hand")}</b></summary>
          <form action={applyByHand}>
            <p className="muted" style={{ marginTop: 10 }}>{t("JSON in the parser’s format. Saving creates or replaces the profile, the person confirms the facts themselves.")}</p>
            <input type="hidden" name="cv" value={id} />
            <label htmlFor="json">JSON</label>
            <textarea id="json" name="json" rows={14} required spellCheck={false} className="code" defaultValue={x ? JSON.stringify(x, null, 2) : ""} />
            <div style={{ marginTop: 12 }}><Submit className="btn ghost">{t("Save the result")}</Submit></div>
          </form>
        </details>
      </section>
    </article>
  );
}
