"use server";
import { redirect } from "next/navigation";
import { CvExtraction } from "@air/core";
import {
  type TaskKind, applyExtraction, createReset, deleteLogin, deleteUserData, getAccount, giftAccess, logAdmin, requestTask, retryCv, saveQuery, setBlocked,
} from "@air/db";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { removeCvs } from "@/lib/storage";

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
  const token = await createReset(sql, user.id);
  await logAdmin(sql, admin.id, "reset_link", user.id);
  return `${process.env.APP_URL ?? ""}/reset?token=${token}`;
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

const TASKS: TaskKind[] = ["crawl_djinni", "enrich_djinni", "crawl_jooble"];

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
  redirect("/admin/jobs?done=query#queries");
}

/** Takes a vacancy down for everyone; the next crawl brings it back only if the source still shows it. */
export async function closeJob(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = str(form, "job");
  await sql`update jobs set closed_at = now() where id = ${id} and closed_at is null`;
  await logAdmin(sql, admin.id, "close_job", id);
  redirect("/admin/jobs?done=closed");
}
