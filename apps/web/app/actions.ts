"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CURRENCIES, type Fact, isCountry, SKIP_REASONS, type ProofProfile, type Workplace, match, normalise, SPEECHES, translator } from "@air/core";
import {
  type AppStatus, PAY_URL, type StatusBefore, accessOf, addFact, askRefund, changePassword, createCvUpload, createOrder, createReset, decide, createPaddleOrder, deleteLogin, deleteUserData,
  editDraft, editFact, followedUp, isPlan, letters, listApplications, loadDraft, loadProfile, login, mailOn, markApplied, mayAskReset, planTitle, queueMail, register, removeFact, restoreStatus,
  resumeSubscription, rowToJob, saveDraft, savePreferences, seller, setConfirmed, setNotes, setStatus, stopForDeletion, stopSubscription, saveWays, toZone, unapply, useReset, userByEmail, waysOf,
} from "@air/db";
import type { Found } from "@/components/shell";
import { clientIp, requireUser, signOut, startSession } from "@/lib/auth";
import { type W, makeW } from "@/lib/t";
import { cvText, MAX_BYTES, ReadError } from "@/lib/cv-text";
import { type CheckState, checkVacancy } from "@/lib/check";
import { sql } from "@/lib/db";
import { confirmedOnly, makeDraft } from "@/lib/draft";
import { currentJobs } from "@/lib/jobs";
import { offer, payConfig } from "@/lib/pay";
import { toRow } from "@/lib/rows";
import { putCv, removeCvs } from "@/lib/storage";
import { getT, here } from "@/lib/i18n";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (form: FormData, k: string) => String(form.get(k) ?? "");
const back = (path: string, error: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${error}`);

export type FormState = { error: string; email?: string; done?: boolean } | null;

/** The vacancy a guest asked about: it waits for them until the CV is read. */
async function remember(form: FormData): Promise<void> {
  const job = str(form, "job");
  if (/^[\w:.-]{3,120}$/.test(job)) (await cookies()).set("air_job", job, { path: "/app", maxAge: 7 * 86_400, httpOnly: true, sameSite: "lax" });
}

/** Errors come back to the form with the address still in it. */
export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").trim(), r = await login(sql, email, str(form, "password"), { ip: await clientIp() });
  if (!r.ok) return { error: r.reason, email };
  await Promise.all([startSession(r.user), learnWays(r.user.id)]);
  redirect("/app");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").trim();
  if (!EMAIL.test(email) || email.length > 254) return { error: "email", email };
  const r = await register(sql, email, str(form, "password"), { ip: await clientIp() });
  if (!r.ok) return { error: r.reason === "too_many" ? "too_many_new" : r.reason, email };
  await Promise.all([startSession(r.user), learnWays(r.user.id), remember(form)]);
  redirect("/app");
}

/** A letter speaks the person's own language; someone who never chose one is answered in the language of the page. */
const voiceTo = async (userId: string, t: W) => { const w = await waysOf(sql, userId); return { t: translator(w.locale ?? t.locale, w.country), tz: toZone(w.tz ?? t.tz) }; };

/** What we learned about a person from their browser, for everything they have not told us themselves. */
async function learnWays(userId: string): Promise<void> {
  const [was, now] = await Promise.all([waysOf(sql, userId), here()]);
  await saveWays(sql, userId, { locale: was.locale ? undefined : now.locale, tz: was.tz ? undefined : now.tz === "UTC" ? undefined : now.tz, country: was.country ? undefined : now.country });
}
/** One of the three from the settings, saved at once. */
export async function saveWaysNow(w: { locale?: string; tz?: string; country?: string }): Promise<void> {
  const user = await requireUser();
  await saveWays(sql, user.id, { locale: w?.locale, tz: w?.tz, country: w?.country });
  revalidatePath("/app", "layout");
}

/** Always the same answer, so nobody can learn who has an account here. */
export async function forgot(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").trim(), t = await getT();
  if (!EMAIL.test(email) || email.length > 254) return { error: "email", email };
  if (!mailOn()) return { error: "no_mail", email };
  if (!(await mayAskReset(sql, email, { ip: await clientIp() }))) return { error: "too_many_new", email };
  const u = await userByEmail(sql, email);
  if (u) { const v = await voiceTo(u.id, t), link = makeW(v.t, v.tz).to(`/reset?token=${await createReset(sql, u.id)}`); await queueMail(sql, { userId: u.id, to: u.email, kind: "reset", ...letters.reset(v, { link: (process.env.APP_URL ?? "") + link, seller: seller() }) }); }
  return { error: "", email, done: true };
}

export async function resetPassword(form: FormData): Promise<void> {
  const token = str(form, "token"), t = await getT();
  const r = await useReset(sql, token, str(form, "password"));
  if (!r.ok) return r.reason === "weak_password" ? back(t.to(`/reset?token=${encodeURIComponent(token)}`), r.reason) : back(t.to("/reset"), r.reason);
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
  const t = await getT();
  await signOut();
  redirect(t.to("/"));
}

const CV_PER_DAY = 10, DRAFTS_PER_DAY = 40;

/** Upload → text. The worker turns the text into a profile in the background. */
export async function uploadCv(form: FormData): Promise<void> {
  const t = await getT();
  const user = await requireUser();
  const pasted = str(form, "text").replace(/\u0000/g, "").trim(), given = form.get("cv");
  const file = pasted ? new File([pasted], t("Pasted text.txt"), { type: "text/plain" }) : given;
  if (!(file instanceof File) || file.size === 0) return back("/app/cv", "nofile");
  if (file.size > MAX_BYTES) return back("/app/cv", "big");
  if (form.get("consent") !== "on") return back("/app/cv", "consent");
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from cv_uploads where user_id = ${user.id} and created_at > now() - interval '24 hours'`;
  if (n!.n >= CV_PER_DAY) return back("/app/cv", "limit");

  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  // A copy: the PDF reader takes the buffer away.
  try { text = await cvText(bytes.slice(), file.type, file.name); }
  catch (e) { return back("/app/cv", pasted ? "short" : e instanceof ReadError ? e.code : "damaged"); }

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
  const en = str(form, "english"), sen = str(form, "seniority"), floor = Number(form.get("salary") || 0), cur = str(form, "currency");
  return {
    targetRoles: list(form.get("roles")).slice(0, 5),
    workplaces: form.getAll("workplace").map(String).filter((w): w is Workplace => ["remote", "hybrid", "onsite"].includes(w)),
    seniority: SENIORITY.includes(sen) ? (sen as ProofProfile["seniority"]) : undefined,
    englishLevel: LEVELS.includes(en) ? en : undefined,
    languages: SPEECHES.filter((l) => form.getAll("speech").includes(l)),
    workAuthorization: [...new Set(form.getAll("auth").map(String))].filter((c) => c === "EU" || isCountry(c)).slice(0, 40),
    locations: list(form.get("city")).slice(0, 3),
    salaryFloor: floor > 0 && floor < 1e9 ? { amount: Math.round(floor * (str(form, "period") === "year" ? 1 : 12)), currency: CURRENCIES.includes(cur) ? cur : "USD" } : undefined, // kept as a yearly figure
  };
}

/** What to look for. Works before the CV is read too: the answers wait for it. */
export async function savePrefs(form: FormData): Promise<{ error?: string }> {
  const t = await getT();
  const user = await requireUser(), prefs = prefsFrom(form);
  if (!prefs.targetRoles.length) return { error: t("Name at least one job title.") };
  if (!prefs.workplaces.length) return { error: t("Choose at least one way of working.") };
  await savePreferences(sql, user.id, prefs);
  revalidatePath("/app", "layout");
  return {};
}

/** How many open vacancies pass the conditions in the form, before saving them, with a few titles to see that we understood. */
export async function countPrefs(form: FormData): Promise<{ n: number; examples: string[] }> {
  const user = await requireUser(), prefs = prefsFrom(form);
  if (!prefs.targetRoles.length || !prefs.workplaces.length) return { n: 0, examples: [] };
  const p = await loadProfile(sql, user.id);
  const who: ProofProfile = { ...p!, ...prefs, facts: [], skills: [] }, fit = (await currentJobs()).filter((j) => match(who, j, { quick: true }).eligible);
  return { n: fit.length, examples: [...new Set(fit.map((j) => j.title.trim()))].slice(0, 3) };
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
  const t = await getT();
  const user = await requireUser();
  if (str(form, "confirm").trim().toUpperCase() !== t("DELETE").toUpperCase()) return back("/app/settings", "confirm");
  await stopForDeletion(sql, payConfig(), user.id);
  await removeCvs(await deleteUserData(sql, user.id));
  await deleteLogin(sql, user.id);
  await signOut();
  redirect(t.to("/?deleted=1"));
}

const STATUSES = ["submitted", "viewed", "screen", "interview", "final", "offer", "rejected", "ghosted", "withdrawn"] as const;

async function jobAndProfile(userId: string, jobId: string) {
  const [row] = await sql`select * from jobs where id = ${jobId}`;
  const p = await loadProfile(sql, userId);
  if (!row || !p?.facts.some((f) => f.confirmed)) redirect("/app");
  return { job: rowToJob(row as never), profile: confirmedOnly(p) };
}
export interface DraftAnswer { error?: string; /** Free letters are used up. */ needPay?: boolean; /** Free letters left after this one, when they are counted. */ left?: number }
export async function draftNow(id: string): Promise<DraftAnswer> {
  const t = await getT();
  const user = await requireUser();
  const { job, profile } = await jobAndProfile(user.id, id);
  const [access, old] = await Promise.all([accessOf(sql, user.id), loadDraft(sql, user.id, id)]);
  // A letter once received can be rewritten. A template one was never counted, so it does not open the door.
  if (!access.canWrite && (!old || old.source === "template")) return { needPay: true };
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from events where user_id = ${user.id} and name = 'draft' and at > now() - interval '24 hours'`;
  if (n!.n >= DRAFTS_PER_DAY) return { error: t("You’ve used all the letters for today. Try tomorrow.") };
  await sql`insert into events (user_id, name) values (${user.id}, 'draft')`;
  try {
    const d = await makeDraft(profile, job);
    // The model was out of reach: the letter they already have is better than a template.
    if (d.source === "template" && old && old.source !== "template") return { error: t("The AI isn’t answering right now, so we kept the previous text. Try again in a few minutes.") };
    await saveDraft(sql, user.id, id, d, access.plan === "free" && d.source !== "template");
  } catch (e) { console.error("draft", id, e); return { error: t("We couldn’t write the letter. Try again in a minute.") }; }
  revalidatePath("/app", "layout");
  return access.plan === "free" ? { left: (await accessOf(sql, user.id)).freeLeft } : {};
}

// ---- Subscription ----

/** An order and the fields for the bank's page. Only from a button: opening or going back to an address never creates one. */
export async function startPayment(plan: string, jobId?: string): Promise<{ error: string } | { url: string; fields: [string, string][] }> {
  const t = await getT();
  const user = await requireUser(), cfg = payConfig(), o = await offer();
  if (!o.open || !isPlan(plan)) return { error: t("Payment is not connected yet.") };
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from orders where user_id = ${user.id} and created_at > now() - interval '1 hour'`;
  if (n!.n >= 20) return { error: t("Too many tries. Try again in an hour or write to us.") };
  const [job] = jobId ? await sql`select id from jobs where id = ${String(jobId)}` : [];
  const name = `${t("AI Recruiter")}. ${planTitle(t, plan)}`, for_ = job?.id as string | undefined;
  if (o.c === "USD") {
    const url = cfg.paddle && (await createPaddleOrder(sql, cfg.paddle, user.id, plan, { name, jobId: for_ }).catch((e) => { console.error("paddle", e); return null; }));
    return url ? { url, fields: [] } : { error: t("The payment provider did not answer. Try again in a minute.") };
  }
  if (!cfg.wfp) return { error: t("Payment is not connected yet.") };
  const fields = await createOrder(sql, cfg.wfp, user.id, plan, { jobId: for_, email: user.email, name, locale: t.locale });
  return { url: PAY_URL, fields: Object.entries(fields).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x): [string, string] => [k, x])) };
}

export interface PayState { status: string; jobId: string | null }
export async function payState(orderId: string): Promise<PayState | null> {
  const user = await requireUser();
  const [o] = await sql`select status, job_id from orders where id = ${String(orderId)} and user_id = ${user.id}`;
  return o ? { status: o.status as string, jobId: o.job_id as string | null } : null;
}

export async function stopRenewal(): Promise<"stopped" | "stopping" | "none"> {
  const user = await requireUser(), cfg = payConfig(), t = await getT();
  const r = await stopSubscription(sql, cfg, user.id);
  if (r !== "none" && mailOn()) {
    const a = await accessOf(sql, user.id);
    await queueMail(sql, { userId: user.id, to: user.email, kind: "stopped", onceKey: `stopped:${a.sub?.id}:${a.until?.toISOString().slice(0, 10)}`, ...letters.stopped(await voiceTo(user.id, t), { app: process.env.APP_URL ?? "", until: a.until, seller: seller() }) });
  }
  revalidatePath("/app", "layout");
  return r;
}
export async function resumeRenewal(): Promise<boolean> {
  const user = await requireUser(), cfg = payConfig(), ok = await resumeSubscription(sql, cfg, user.id);
  revalidatePath("/app", "layout");
  return ok;
}
export async function refundNow(orderId: string): Promise<number | null> {
  const user = await requireUser(), r = await askRefund(sql, user.id, String(orderId));
  revalidatePath("/app", "layout");
  return r?.amount ?? null;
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
  const t = await getT();
  const user = await requireUser(), words = normalise(String(q).slice(0, 80)).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const p = await loadProfile(sql, user.id);
  if (!p?.facts.some((f) => f.confirmed)) return [];
  const mine = confirmedOnly(p);
  const hits = (await currentJobs()).filter((j) => { const t = normalise(`${j.title} ${j.company}`); return words.every((w) => t.includes(w)); }).slice(0, 200);
  return hits.map((job) => ({ job, m: match(mine, job) })).sort((a, b) => Number(b.m.eligible) - Number(a.m.eligible) || b.m.score - a.m.score).slice(0, 8)
    .map(({ job, m }) => { const r = toRow(t, { job, match: m }); return { href: `/app/jobs/${encodeURIComponent(job.id)}`, title: job.title, note: `${job.company}. ${r.line}`, kind: m.eligible ? t("Right for me") : t("Conditions don’t suit me") }; });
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
