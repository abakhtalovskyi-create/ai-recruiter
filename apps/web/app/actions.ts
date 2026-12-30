"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SKIP_REASONS, type ProofProfile, type Workplace, match } from "@air/core";
import {
  changePassword, confirmFacts, createCvUpload, decide, deleteLogin, deleteUserData, hasAccess, loadProfile, login, markApplied, register,
  rowToJob, saveDraft, savePreferences, setNotes, setStatus, useReset,
} from "@air/db";
import { clientIp, requireUser, signOut, startSession } from "@/lib/auth";
import { cvText, MAX_BYTES, ReadError } from "@/lib/cv-text";
import { sql } from "@/lib/db";
import { confirmedOnly, makeDraft } from "@/lib/draft";
import { putCv, removeCvs } from "@/lib/storage";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (form: FormData, k: string) => String(form.get(k) ?? "");
const back = (path: string, error: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${error}`);

export async function signIn(form: FormData): Promise<void> {
  const r = await login(sql, str(form, "email"), str(form, "password"), { ip: await clientIp() });
  if (!r.ok) return back("/login", r.reason);
  await startSession(r.user);
  redirect("/app");
}

export async function signUp(form: FormData): Promise<void> {
  const email = str(form, "email").trim();
  if (!EMAIL.test(email) || email.length > 254) return back("/register", "email");
  const r = await register(sql, email, str(form, "password"), { ip: await clientIp() });
  if (!r.ok) return back("/register", r.reason);
  await startSession(r.user);
  redirect("/app");
}

export async function resetPassword(form: FormData): Promise<void> {
  const token = str(form, "token");
  const r = await useReset(sql, token, str(form, "password"));
  if (!r.ok) return r.reason === "weak_password" ? back(`/reset?token=${encodeURIComponent(token)}`, r.reason) : back("/reset", r.reason);
  await startSession(r.user);
  redirect("/app");
}

export async function newPassword(form: FormData): Promise<void> {
  const user = await requireUser();
  const r = await changePassword(sql, user.id, str(form, "current"), str(form, "password"));
  if (!r.ok) return back("/app/settings", r.reason);
  await startSession({ id: user.id, email: user.email, version: r.version });
  redirect("/app/settings?done=password");
}

export async function logout(): Promise<void> {
  await signOut();
  redirect("/");
}

const CV_PER_DAY = 10, DRAFTS_PER_DAY = 40;

/** Upload → text. The worker turns the text into a profile in the background. */
export async function uploadCv(form: FormData): Promise<void> {
  const user = await requireUser();
  const file = form.get("cv");
  if (!(file instanceof File) || file.size === 0) return back("/app/cv", "nofile");
  if (file.size > MAX_BYTES) return back("/app/cv", "big");
  if (form.get("consent") !== "on") return back("/app/cv", "consent");
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from cv_uploads where user_id = ${user.id} and created_at > now() - interval '24 hours'`;
  if (n!.n >= CV_PER_DAY) return back("/app/cv", "limit");

  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  // A copy: the PDF reader takes the buffer away.
  try { text = await cvText(bytes.slice(), file.type, file.name); }
  catch (e) { return back("/app/cv", e instanceof ReadError ? e.code : "damaged"); }

  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const path = `${user.id}/${Date.now()}-${safeName}`;
  await putCv(path, bytes);
  await createCvUpload(sql, { userId: user.id, fileName: file.name.slice(0, 200), mime: file.type, storagePath: path, text });
  await sql`insert into consents (user_id, purpose, granted) values (${user.id}, 'process_cv', true)`;
  redirect("/app");
}

const list = (v: FormDataEntryValue | null) => String(v ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const SENIORITY = ["intern", "junior", "mid", "senior", "lead", "manager"];

export async function savePrefs(form: FormData): Promise<void> {
  const user = await requireUser();
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.length) redirect("/app");
  const targetRoles = list(form.get("roles")).slice(0, 5);
  const workplaces = form.getAll("workplace").map(String).filter((w): w is Workplace => ["remote", "hybrid", "onsite"].includes(w));
  if (!targetRoles.length) return back("/app/profile", "roles");
  if (!workplaces.length) return back("/app/profile", "workplace");
  const en = str(form, "english"), sen = str(form, "seniority"), floor = Number(form.get("salary") || 0);
  await savePreferences(sql, user.id, {
    targetRoles, workplaces,
    seniority: SENIORITY.includes(sen) ? (sen as ProofProfile["seniority"]) : undefined,
    englishLevel: LEVELS.includes(en) ? en : undefined,
    workAuthorization: [...new Set([...form.getAll("auth").map(String), ...list(form.get("auth_other"))].map((c) => c.toUpperCase()))].filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 40),
    locations: list(form.get("city")).slice(0, 3),
    salaryFloor: floor > 0 && floor < 1_000_000 ? { amount: Math.round(floor * 12), currency: "USD" } : undefined, // form is monthly, store yearly
  });
  redirect("/app/profile?done=prefs");
}

export async function saveFacts(form: FormData): Promise<void> {
  const user = await requireUser();
  const n = await confirmFacts(sql, user.id, form.getAll("fact").map(String));
  if (!n) return back("/app/profile", "facts");
  redirect("/app/report");
}

export async function deleteMe(form: FormData): Promise<void> {
  const user = await requireUser();
  if (str(form, "confirm").trim().toUpperCase() !== "ВИДАЛИТИ") return back("/app/settings", "confirm");
  await removeCvs(await deleteUserData(sql, user.id));
  await deleteLogin(sql, user.id);
  await signOut();
  redirect("/?deleted=1");
}

const STATUSES = ["submitted", "viewed", "screen", "interview", "final", "offer", "rejected", "ghosted", "withdrawn"] as const;

async function jobAndProfile(userId: string, jobId: string) {
  const [row] = await sql`select * from jobs where id = ${jobId}`;
  const p = await loadProfile(sql, userId);
  if (!row || !p?.facts.some((f) => f.confirmed)) redirect("/app");
  return { job: rowToJob(row as never), profile: confirmedOnly(p) };
}
const jobPath = (id: string) => `/app/jobs/${encodeURIComponent(id)}`;

export async function generateDraft(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = str(form, "job");
  const { job, profile } = await jobAndProfile(user.id, id);
  if (!(await hasAccess(sql, user.id))) redirect("/app/billing?need=1");
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from events where user_id = ${user.id} and name = 'draft' and at > now() - interval '24 hours'`;
  if (n!.n >= DRAFTS_PER_DAY) return back(jobPath(id), "limit");
  await sql`insert into events (user_id, name) values (${user.id}, 'draft')`;
  await saveDraft(sql, user.id, id, await makeDraft(profile, job));
  // Same address, so there is nothing to navigate to: re-render it with the new text.
  revalidatePath(jobPath(id));
}

/** Skip (with a reason) or save a vacancy; the ranking learns from both. */
export async function decideJob(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = str(form, "job"), what = str(form, "decision"), reason = str(form, "reason");
  const { job, profile } = await jobAndProfile(user.id, id);
  await decide(sql, user.id, match(profile, job), what === "skip" || what === "save" ? what : null, what === "skip" && reason in SKIP_REASONS ? reason : undefined);
  revalidatePath("/app", "layout");
  const to = str(form, "back");
  redirect(/^\/app\/jobs(\?|$)/.test(to) ? to : jobPath(id));
}

export async function applied(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = str(form, "job");
  const [row] = await sql<{ source: string }[]>`select source from jobs where id = ${id}`;
  if (!row) redirect("/app");
  await markApplied(sql, user.id, id, row.source === "djinni" ? "djinni" : row.source === "jooble" ? "jooble" : "manual");
  redirect("/app/applications?done=applied");
}

export async function updateApplication(form: FormData): Promise<void> {
  const user = await requireUser();
  const status = str(form, "status"), id = str(form, "app");
  if ((STATUSES as readonly string[]).includes(status) && status !== str(form, "was")) await setStatus(sql, user.id, id, status as (typeof STATUSES)[number]);
  await setNotes(sql, user.id, id, str(form, "notes"));
  redirect("/app/applications?done=saved");
}

export async function stopTelegram(): Promise<void> {
  const user = await requireUser();
  await sql`update profiles set telegram_chat_id = null where user_id = ${user.id}`;
  redirect("/app/settings?done=telegram");
}
