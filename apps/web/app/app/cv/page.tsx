import type { Metadata } from "next";
import { Upload } from "@/components/cv";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("New CV") });

export default async function Cv({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const t = await getT();
  const user = await requireUser();
  const [has] = await sql`select 1 from facts where user_id = ${user.id} limit 1`;
  const { error } = await searchParams;
  return <div className="page"><Flash text={error && errorText(t, error)} bad /><Upload title={has ? t("Update your CV") : t("Upload your CV")}><p>{has && t("Everything you’ve confirmed or added yourself will stay. ")}</p></Upload></div>;
}
