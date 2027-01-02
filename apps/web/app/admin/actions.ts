"use server";
import { redirect } from "next/navigation";
import { CvExtraction } from "@air/core";
import {
  type TaskKind, applyExtraction, createReset, deleteLogin, deleteUserData, getAccount, giftAccess, letters, listUsers, logAdmin, mailOn, payRefund, refundedByHand, queueMail, retryAnalysis, requestTask, retryCv, saveQuery, seller, setBlocked, stopForDeletion, voiceOf,
} from "@air/db";
import type { Found } from "@/components/shell";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { payConfig } from "@/lib/pay";
import { removeCvs } from "@/lib/storage";
import { getT } from "@/lib/i18n";
import { makeW } from "@/lib/t";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

/** The person a form is about, or back to the list. */
async function target(form: FormData) {
  const admin = await requireAdmin();
  const user = await getAccount(sql, str(form, "user"));
  if (!user) redirect("/admin/users");
  return { admin, user, path: `/admin/users/${user.id}` };
}

/** A one-time link, shown to the admin right in the form: it never goes into a URL or a log. */
export async function resetLink(_: string | null, form: FormData): Promise<string | null> {
  const { admin, user } = await target(form);
  // Otherwise one admin could take over another's account.
  if (user.isAdmin && user.id !== admin.id) return null;
  const token = await createReset(sql, user.id), v = await voiceOf(sql, user.id);
  await logAdmin(sql, admin.id, "reset_link", user.id);
  return `${process.env.APP_URL ?? ""}${makeW(v.t, v.tz).to(`/reset?token=${token}`)}`;
}

export async function readAgain(form: FormData): Promise<void> {
  const { admin, user, path } = await target(form);
  if (await retryAnalysis(sql, user.id)) await logAdmin(sql, admin.id, "analysis_again", user.id);
  redirect(path);
}
export async function gift(form: FormData): Promise<void> {
  const { admin, user, path } = await target(form);
  const days = Math.trunc(Number(str(form, "days")));
  if (days >= 1 && days <= 365) {
    await giftAccess(sql, user.id, days);
    await logAdmin(sql, admin.id, `gift_${days}`, user.id);
  }
  redirect(`${path}?done=gift`);
}

/** Sends the money back through the bank and tells the person. */
export async function refund(form: FormData): Promise<void> {
  const admin = await requireAdmin(), cfg = payConfig();
  const r = await payRefund(sql, cfg, Math.trunc(Number(str(form, "request"))));
  if (!r.ok) redirect(`/admin/payments?error=${encodeURIComponent(r.note ?? "")}`);
  const u = r.userId ? await getAccount(sql, r.userId) : undefined;
  // Paddle checks a refund itself first; the letter goes when it says yes.
  if (u && !r.sent && mailOn()) await queueMail(sql, { userId: u.id, to: u.email, kind: "refund", onceKey: `refund:${str(form, "request")}`, ...letters.refund(await voiceOf(sql, u.id), { amount: r.amount ?? 0, currency: r.currency ?? "USD", seller: seller() }) });
  await logAdmin(sql, admin.id, "refund", r.userId ?? undefined);
  redirect(`/admin/payments?done=${r.sent ? "sent" : "refund"}`);
}

/** The payment is too old for the provider, so the owner sent the money themselves. */
export async function refundByHand(form: FormData): Promise<void> {
  const admin = await requireAdmin(), r = await refundedByHand(sql, Math.trunc(Number(str(form, "request"))));
  const u = r.ok && r.userId ? await getAccount(sql, r.userId) : undefined;
  if (u && mailOn()) await queueMail(sql, { userId: u.id, to: u.email, kind: "refund", onceKey: `refund:${str(form, "request")}`, ...letters.refund(await voiceOf(sql, u.id), { amount: r.amount ?? 0, currency: r.currency ?? "USD", seller: seller() }) });
  if (r.ok) await logAdmin(sql, admin.id, "refund_by_hand", r.userId ?? undefined);
  redirect("/admin/payments?done=refund");
}

export async function block(form: FormData): Promise<void> {
  const { admin, user, path } = await target(form);
  const on = str(form, "on") === "1";
  if (user.isAdmin) redirect(path);
  await setBlocked(sql, user.id, on);
  await logAdmin(sql, admin.id, on ? "block" : "unblock", user.id);
  redirect(`${path}?done=${on ? "blocked" : "unblocked"}`);
}

export async function removeUser(form: FormData): Promise<void> {
  const { admin, user, path } = await target(form);
  if (user.isAdmin || str(form, "confirm").trim().toLowerCase() !== user.email.toLowerCase()) redirect(`${path}?error=confirm_email`);
  // Before the data goes: otherwise the bank would keep charging somebody who no longer has an account.
  await stopForDeletion(sql, payConfig(), user.id);
  await removeCvs(await deleteUserData(sql, user.id));
  await deleteLogin(sql, user.id);
  await logAdmin(sql, admin.id, "delete_user", user.id);
  redirect("/admin/users?done=deleted");
}

export async function retry(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = str(form, "cv");
  if (/^[0-9a-f-]{36}$/i.test(id) && (await retryCv(sql, id))) await logAdmin(sql, admin.id, "cv_retry", id);
  redirect("/admin/cv?done=retry");
}

export async function applyByHand(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = str(form, "cv");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/cv");
  let raw: unknown;
  try { raw = JSON.parse(str(form, "json")); } catch { redirect(`/admin/cv/${id}?error=json`); }
  const x = CvExtraction.safeParse(raw);
  if (!x.success || !x.data.facts.length) redirect(`/admin/cv/${id}?error=json`);
  await applyExtraction(sql, id, x.data);
  await logAdmin(sql, admin.id, "cv_by_hand", id);
  redirect("/admin/cv?done=applied");
}

/** Every CV that failed goes back to the queue, for when the cause was on our side. */
export async function retryAll(): Promise<void> {
  const admin = await requireAdmin();
  const rows = await sql<{ id: string }[]>`select id from cv_uploads where status = 'failed' and text is not null limit 200`;
  for (const r of rows) await retryCv(sql, r.id);
  if (rows.length) await logAdmin(sql, admin.id, "cv_retry_all", String(rows.length));
  redirect("/admin/cv?done=retry");
}

export async function findPeople(q: string): Promise<Found[]> {
  const t = await getT();
  await requireAdmin();
  const { rows } = await listUsers(sql, { q: String(q).slice(0, 80), size: 8 });
  return rows.map((u) => ({ href: `/admin/users/${u.id}`, title: u.email, note: u.headline ?? t("no CV"), kind: t("Person") }));
}

const TASKS: TaskKind[] = ["crawl_djinni", "enrich_djinni", "crawl_jooble", "crawl_boards", "crawl_feeds"];

export async function runTask(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const kind = str(form, "kind") as TaskKind;
  if (TASKS.includes(kind) && (await requestTask(sql, kind))) await logAdmin(sql, admin.id, kind);
  redirect("/admin/jobs?done=task");
}

export async function updateQuery(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const q = { source: str(form, "source"), query: str(form, "query"), pages: Number(str(form, "pages")), active: form.get("active") === "on" };
  await saveQuery(sql, q);
  await logAdmin(sql, admin.id, "query", `${q.source}: ${q.query}`.slice(0, 120));
  redirect("/admin/jobs?done=query");
}

/** Takes a vacancy down for everyone; the next crawl brings it back only if the source still shows it. */
export async function closeJob(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = str(form, "job");
  await sql`update jobs set closed_at = now() where id = ${id} and closed_at is null`;
  await logAdmin(sql, admin.id, "close_job", id);
  redirect("/admin/jobs?done=closed");
}
