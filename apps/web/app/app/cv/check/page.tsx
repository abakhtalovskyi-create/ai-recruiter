import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { Facts } from "@/components/cv";
import { requireUser } from "@/lib/auth";
import { factRows, readCvText } from "@/lib/cv-view";
import { sql } from "@/lib/db";

export const metadata: Metadata = { title: "Перевір факти" };

/** Its own address, so the first tick does not throw the person out of the list. */
export default async function Check() {
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.length) redirect("/app");
  const text = await readCvText(user.id);
  return (
    <div className="page">
      <div className="head tight"><div><h1>Ось що ми прочитали. Це правда?</h1><p className="muted">Познач правильне. Тільки воно потрапить у твої відгуки.<span className="only-big"> Обери факт, щоб побачити рядок у резюме.</span></p></div></div>
      <Facts facts={await factRows(p, text)} text={text} first />
    </div>
  );
}
