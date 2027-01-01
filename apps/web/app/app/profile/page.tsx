import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { Facts } from "@/components/cv";
import { Prefs } from "@/components/prefs";
import { requireUser } from "@/lib/auth";
import { factRows, prefLists, prefValues, readCvText } from "@/lib/cv-view";
import { sql } from "@/lib/db";
import { msg } from "@air/core/src/i18n/t";
import { getT, here } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Profile") });

export default async function Profile() {
  const t = await getT();
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.length) redirect("/app");
  const text = await readCvText(user.id), rows = await factRows(p, text);
  return (
    <div className="page">
      <div className="head"><div><h1>{t("Profile")}</h1><p className="muted">{p.headline ?? t("What you’re looking for and what your letters stand on")}</p></div><Link className="btn ghost sm" href="/app/cv">{t("Upload a new CV")}</Link></div>
      <section style={{ maxWidth: 720 }}><h2 className="part-h" style={{ marginBottom: 16 }}>{t("What you’re looking for")}</h2><Prefs v={prefValues(p, text, (await here()).country, t.tag.slice(0, 2))} lists={prefLists(t)} /></section>
      <section className="part"><h2>{t("Facts")}</h2><p className="muted">{t("Only marked facts get into letters. Pick a fact to see the line in your CV.")}</p><Facts facts={rows} text={text} first={false} /></section>
    </div>
  );
}
