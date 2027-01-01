import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { Facts } from "@/components/cv";
import { requireUser } from "@/lib/auth";
import { factRows, readCvText } from "@/lib/cv-view";
import { sql } from "@/lib/db";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Check the facts") });

/** Its own address, so the first tick does not throw the person out of the list. */
export default async function Check() {
  const t = await getT();
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.length) redirect("/app");
  const text = await readCvText(user.id);
  return (
    <div className="page">
      <div className="head tight"><div><h1>{t("Here’s what we read. Is it true?")}</h1><p className="muted">{rich(t, "Mark what is right. Only that will get into your letters.<span> Pick a fact to see the line in your CV.</span>", { span: (c) => <span className="only-big">{c}</span> })}</p></div></div>
      <Facts facts={await factRows(p, text)} text={text} first />
    </div>
  );
}
