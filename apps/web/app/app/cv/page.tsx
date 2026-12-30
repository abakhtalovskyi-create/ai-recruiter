import type { Metadata } from "next";
import { Upload } from "@/components/cv";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";

export const metadata: Metadata = { title: "Нове резюме" };

export default async function Cv({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const [has] = await sql`select 1 from facts where user_id = ${user.id} limit 1`;
  const { error } = await searchParams;
  return <div className="page"><Flash text={error && errorText(error)} bad /><Upload title={has ? "Онови резюме" : "Завантаж резюме"}><p>{has && "Усе, що вже підтверджено або додано власноруч, залишиться. "}PDF, DOCX або TXT, до 8 МБ.</p></Upload></div>;
}
