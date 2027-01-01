"use client";
import { Lost } from "@/components/lost";
import { useT } from "@/components/i18n";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return <Lost title={t("The page didn’t open")} text={t("The mistake is on our side, your data is safe.")}><p className="row"><button className="btn" onClick={reset}>{t("Try again")}</button><a className="btn ghost" href={t.to("/")}>{t("To the front page")}</a></p>{error.digest && <p className="muted small" style={{ marginTop: 20 }}>{t("If it happens again, send us this code: {digest}", { digest: error.digest })}</p>}</Lost>;
}
