import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadProfile } from "@air/db";
import { Facts } from "@/components/cv";
import { Prefs } from "@/components/prefs";
import { requireUser } from "@/lib/auth";
import { factRows, prefValues, readCvText } from "@/lib/cv-view";
import { sql } from "@/lib/db";

export const metadata: Metadata = { title: "Профіль" };

export default async function Profile() {
  const user = await requireUser(), p = await loadProfile(sql, user.id);
  if (!p?.facts.length) redirect("/app");
  const text = await readCvText(user.id), rows = await factRows(p, text);
  return (
    <div className="page">
      <div className="head"><div><h1>Профіль</h1><p className="muted">{p.headline ?? "Що ти шукаєш і на що спираються твої відгуки"}</p></div><Link className="btn ghost sm" href="/app/cv">Завантажити нове резюме</Link></div>
      <section style={{ maxWidth: 720 }}><h2 className="part-h" style={{ marginBottom: 16 }}>Що шукаєш</h2><Prefs v={prefValues(p, text)} /></section>
      <section className="part"><h2>Факти</h2><p className="muted">Лише позначене потрапляє у відгуки. Обери факт, щоб побачити рядок у резюме.</p><Facts facts={rows} text={text} first={false} /></section>
    </div>
  );
}
