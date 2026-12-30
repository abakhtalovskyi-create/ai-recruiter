"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type Fact, SKIP_REASONS, type ProofProfile, type Workplace, match, normalise } from "@air/core";
import {
  type AppStatus, type StatusBefore, addFact, changePassword, createCvUpload, decide, deleteLogin, deleteUserData, editDraft, editFact, followedUp, hasAccess,
  listApplications, loadProfile, login, markApplied, register, removeFact, restoreStatus, rowToJob, saveDraft, savePreferences, setConfirmed, setNotes, setStatus,
  unapply, useReset,
} from "@air/db";
import type { Found } from "@/components/shell";
import { clientIp, requireUser, signOut, startSession } from "@/lib/auth";
import { cvText, MAX_BYTES, ReadError } from "@/lib/cv-text";
import { type CheckState, checkVacancy } from "@/lib/check";
import { sql } from "@/lib/db";
import { confirmedOnly, makeDraft } from "@/lib/draft";
import { currentJobs } from "@/lib/jobs";
import { toRow } from "@/lib/rows";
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

function prefsFrom(form: FormData) {
  const en = str(form, "english"), sen = str(form, "seniority"), floor = Number(form.get("salary") || 0);
  return {
    targetRoles: list(form.get("roles")).slice(0, 5),
    workplaces: form.getAll("workplace").map(String).filter((w): w is Workplace => ["remote", "hybrid", "onsite"].includes(w)),
    seniority: SENIORITY.includes(sen) ? (sen as ProofProfile["seniority"]) : undefined,
    englishLevel: LEVELS.includes(en) ? en : undefined,
    workAuthorization: [...new Set([...form.getAll("auth").map(String), ...list(form.get("auth_other"))].map((c) => c.toUpperCase()))].filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 40),
    locations: list(form.get("city")).slice(0, 3),
    salaryFloor: floor > 0 && floor < 1_000_000 ? { amount: Math.round(floor * 12), currency: "USD" } : undefined, // form is monthly, store yearly
  };
}

/** What to look for. Works before the CV is read too: the answers wait for it. */
export async function savePrefs(form: FormData): Promise<{ error?: string }> {
  const user = await requireUser(), prefs = prefsFrom(form);
  if (!prefs.targetRoles.length) return { error: "Вкажи хоча б одну посаду." };
  if (!prefs.workplaces.length) return { error: "Обери хоча б один формат роботи." };
  await savePreferences(sql, user.id, prefs);
  revalidatePath("/app", "layout");
  return {};
}

/** How many open vacancies pass the conditions in the form, before saving them. */
export async function countPrefs(form: FormData): Promise<number> {
  const user = await requireUser(), prefs = prefsFrom(form);
  if (!prefs.targetRoles.length || !prefs.workplaces.length) return 0;
  const p = await loadProfile(sql, user.id);
  const who: ProofProfile = { ...p!, ...prefs, facts: [], skills: [] };
  return (await currentJobs()).filter((j) => match(who, j).eligible).length;
}

export async function confirmFactsNow(ids: string[], on: boolean): Promise<void> {
  const user = await requireUser();
  await setConfirmed(sql, user.id, ids.map(String).slice(0, 200), !!on);
  revalidatePath("/app", "layout");
}
export async function editFactNow(id: string, text: string): Promise<boolean> {
  const user = await requireUser(), ok = await editFact(sql, user.id, String(id), String(text));
  revalidatePath("/app", "layout");
  return ok;
}
export async function addFactNow(kind: string, text: string): Promise<boolean> {
  const user = await requireUser(), id = await addFact(sql, user.id, String(kind) as Fact["kind"], String(text));
  revalidatePath("/app", "layout");
  return !!id;
}
export async function removeFactNow(id: string): Promise<void> {
  const user = await requireUser();
  await removeFact(sql, user.id, String(id));
  revalidatePath("/app", "layout");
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
export async function draftNow(id: string): Promise<{ error?: string }> {
  const user = await requireUser();
  const { job, profile } = await jobAndProfile(user.id, id);
  if (!(await hasAccess(sql, user.id))) redirect("/app/billing?need=1");
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from events where user_id = ${user.id} and name = 'draft' and at > now() - interval '24 hours'`;
  if (n!.n >= DRAFTS_PER_DAY) return { error: "На сьогодні ліміт текстів вичерпано. Спробуй завтра." };
  await sql`insert into events (user_id, name) values (${user.id}, 'draft')`;
  try { await saveDraft(sql, user.id, id, await makeDraft(profile, job)); }
  catch (e) { console.error("draft", id, e); return { error: "Не вдалося скласти текст. Спробуй ще раз за хвилину." }; }
  revalidatePath("/app", "layout");
  return {};
}

/** Skip (with a reason), save, or take the choice back; the ranking learns from both. */
export async function decideNow(id: string, what: "skip" | "save" | null, reason?: string): Promise<void> {
  const user = await requireUser();
  const { job, profile } = await jobAndProfile(user.id, String(id));
  await decide(sql, user.id, match(profile, job), what === "skip" || what === "save" ? what : null, what === "skip" && reason && reason in SKIP_REASONS ? reason : undefined);
  revalidatePath("/app", "layout");
}

export async function applyNow(id: string): Promise<void> {
  const user = await requireUser();
  const [row] = await sql<{ source: string }[]>`select source from jobs where id = ${String(id)}`;
  if (!row) return;
  await markApplied(sql, user.id, String(id), row.source === "djinni" ? "djinni" : row.source === "jooble" ? "jooble" : "manual");
  revalidatePath("/app", "layout");
}
export async function unapplyNow(id: string): Promise<void> {
  const user = await requireUser();
  await unapply(sql, user.id, String(id));
  revalidatePath("/app", "layout");
}

export async function editDraftNow(id: string, text: string): Promise<boolean> {
  const user = await requireUser();
  return editDraft(sql, user.id, String(id), String(text));
}

/** Moves an application and says where it was, so the move can be taken back with the same day count. */
export async function moveApp(id: string, status: string): Promise<StatusBefore | null> {
  const user = await requireUser();
  if (!(STATUSES as readonly string[]).includes(status)) return null;
  const was = (await listApplications(sql, user.id)).find((a) => a.id === id);
  if (!was || !(await setStatus(sql, user.id, was.id, status as AppStatus))) return null;
  revalidatePath("/app", "layout");
  return { status: was.status, statusChangedAt: was.statusChangedAt.toISOString(), remindAt: was.remindAt?.toISOString() ?? null };
}
export async function moveBack(id: string, before: StatusBefore): Promise<void> {
  const user = await requireUser();
  if ((STATUSES as readonly string[]).includes(before?.status)) await restoreStatus(sql, user.id, String(id), before);
  revalidatePath("/app", "layout");
}
export async function followedUpNow(id: string): Promise<void> {
  const user = await requireUser();
  await followedUp(sql, user.id, String(id));
  revalidatePath("/app", "layout");
}
export async function saveNotesNow(id: string, notes: string): Promise<void> {
  const user = await requireUser();
  await setNotes(sql, user.id, String(id), String(notes));
  revalidatePath("/app/applications");
}

/** Search from anywhere in the cabinet: vacancies that suit the person first, then the rest of the market. */
export async function findNow(q: string): Promise<Found[]> {
  const user = await requireUser(), words = normalise(String(q).slice(0, 80)).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return [];
  const mine = confirmedOnly(p);
  const hits = (await currentJobs()).filter((j) => { const t = normalise(`${j.title} ${j.company}`); return words.every((w) => t.includes(w)); }).slice(0, 200);
  return hits.map((job) => ({ job, m: match(mine, job) })).sort((a, b) => Number(b.m.eligible) - Number(a.m.eligible) || b.m.score - a.m.score).slice(0, 8)
    .map(({ job, m }) => { const r = toRow({ job, match: m }); return { href: `/app/jobs/${encodeURIComponent(job.id)}`, title: job.title, note: `${job.company}. ${r.line}`, kind: m.eligible ? "Підходить" : "Не твої умови" }; });
}

export async function stopTelegram(): Promise<void> {
  const user = await requireUser();
  await sql`update profiles set telegram_chat_id = null where user_id = ${user.id}`;
  redirect("/app/settings?done=telegram");
}

/** Open to everyone: the check on the first page. */
export async function check(_: CheckState, form: FormData): Promise<CheckState> {
  return checkVacancy(str(form, "url").slice(0, 400));
}
