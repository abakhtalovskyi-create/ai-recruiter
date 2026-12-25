"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type ProofProfile, type Workplace, toProfile } from "@air/core";
import { confirmFacts, createCvUpload, deleteUserData, loadProfile, saveProfile, setCvExtraction } from "@air/db";
import { devSignIn, requireUser, signOut, supabaseEnabled, supabaseServer } from "@/lib/auth";
import { cvText, MAX_BYTES } from "@/lib/cv-text";
import { sql } from "@/lib/db";
import { putCv, removeCvs } from "@/lib/storage";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signIn(form: FormData): Promise<void> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) redirect("/login?error=email");
  if (supabaseEnabled()) {
    const origin = (await headers()).get("origin") ?? process.env.APP_URL ?? "";
    const { error } = await (await supabaseServer()).auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
    redirect(error ? "/login?error=send" : "/login?sent=1");
  }
  await devSignIn(email);
  redirect("/app");
}

export async function logout(): Promise<void> {
  await signOut();
  redirect("/");
}

const DEFAULT_PREFS = { workplaces: ["remote", "hybrid"] as Workplace[], workAuthorization: ["UA"] };

/** Upload → text → (if a Claude key is set) structured profile with unconfirmed facts. */
export async function uploadCv(form: FormData): Promise<void> {
  const user = await requireUser();
  const file = form.get("cv");
  if (!(file instanceof File) || file.size === 0) redirect("/app?error=nofile");
  if (file.size > MAX_BYTES) redirect("/app?error=big");
  if (form.get("consent") !== "on") redirect("/app?error=consent");

  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try { text = await cvText(bytes, file.type, file.name); }
  catch (e) { redirect(`/app?error=read&msg=${encodeURIComponent((e as Error).message)}`); }

  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const path = `${user.id}/${Date.now()}-${safeName}`;
  await putCv(path, bytes, file.type || "application/octet-stream");
  const uploadId = await createCvUpload(sql, { userId: user.id, fileName: file.name, mime: file.type, storagePath: path, text });
  await sql`insert into consents (user_id, purpose, granted) values (${user.id}, 'process_cv', true)`;

  if (!process.env.ANTHROPIC_API_KEY) redirect("/app?cv=queued"); // parsed by hand for now (concierge)

  // Heavy import only when used. TODO(sprint 2): move to the worker queue.
  const { extractCv } = await import("@air/core/src/llm/cv-extract");
  try {
    const x = await extractCv(text);
    await setCvExtraction(sql, uploadId, x);
    const prev = await loadProfile(sql, user.id);
    const prefs = prev?.workAuthorization.length
      ? { workplaces: prev.workplaces as Workplace[], workAuthorization: prev.workAuthorization, salaryFloor: prev.salaryFloor }
      : DEFAULT_PREFS;
    await saveProfile(sql, toProfile(user.id, x, prefs), { cvUploadId: uploadId });
  } catch (e) {
    await setCvExtraction(sql, uploadId, { error: String(e) });
    redirect("/app?error=extract");
  }
  redirect("/app/profile");
}

const list = (v: FormDataEntryValue | null) => String(v ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const SENIORITY = ["intern", "junior", "mid", "senior", "lead", "manager"];

export async function savePrefs(form: FormData): Promise<void> {
  const user = await requireUser();
  const p: ProofProfile = (await loadProfile(sql, user.id))!;
  const en = String(form.get("english") ?? "");
  const sen = String(form.get("seniority") ?? "");
  const floor = Number(form.get("salary") ?? 0);
  const next: ProofProfile = {
    ...p,
    targetRoles: list(form.get("roles")).slice(0, 5),
    seniority: SENIORITY.includes(sen) ? (sen as ProofProfile["seniority"]) : p.seniority,
    englishLevel: LEVELS.includes(en) ? en : undefined,
    workplaces: form.getAll("workplace").map(String).filter((w): w is Workplace => ["remote", "hybrid", "onsite"].includes(w)),
    workAuthorization: list(form.get("auth")).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)),
    locations: list(form.get("city")).slice(0, 3),
    salaryFloor: floor > 0 ? { amount: Math.round(floor * 12), currency: "USD" } : undefined, // form is monthly, store yearly
  };
  await saveProfile(sql, next);
  redirect("/app/profile?saved=1");
}

export async function saveFacts(form: FormData): Promise<void> {
  const user = await requireUser();
  await confirmFacts(sql, user.id, form.getAll("fact").map(String));
  redirect("/app/report");
}

export async function deleteMe(form: FormData): Promise<void> {
  const user = await requireUser();
  if (form.get("confirm") !== "ВИДАЛИТИ") redirect("/app/profile?error=confirm");
  await removeCvs(await deleteUserData(sql, user.id));
  await signOut();
  redirect("/?deleted=1");
}

const STATUSES = ["submitted", "viewed", "screen", "interview", "final", "offer", "rejected", "ghosted", "withdrawn"] as const;

export async function generateDraft(form: FormData): Promise<void> {
  const user = await requireUser();
  const jobId = String(form.get("job") ?? "");
  const [row] = await sql`select * from jobs where id = ${jobId}`;
  const p = await loadProfile(sql, user.id);
  if (!row || !p) redirect("/app");
  const { hasAccess } = await import("@air/db");
  if (!(await hasAccess(sql, user.id))) redirect("/app/billing");
  const { makeDraft, confirmedOnly } = await import("@/lib/draft");
  const { rowToJob, saveDraft } = await import("@air/db");
  await saveDraft(sql, user.id, jobId, await makeDraft(confirmedOnly(p), rowToJob(row as never)));
  redirect(`/app/jobs/${encodeURIComponent(jobId)}`);
}

export async function applied(form: FormData): Promise<void> {
  const user = await requireUser();
  const jobId = String(form.get("job") ?? "");
  const [row] = await sql<{ source: string }[]>`select source from jobs where id = ${jobId}`;
  if (!row) redirect("/app");
  const { markApplied } = await import("@air/db");
  await markApplied(sql, user.id, jobId, row.source === "djinni" ? "djinni" : row.source === "jooble" ? "jooble" : "manual");
  redirect("/app/applications");
}

export async function changeStatus(form: FormData): Promise<void> {
  const user = await requireUser();
  const status = String(form.get("status") ?? "");
  if (!(STATUSES as readonly string[]).includes(status)) redirect("/app/applications");
  const { setStatus } = await import("@air/db");
  await setStatus(sql, user.id, String(form.get("app") ?? ""), status as (typeof STATUSES)[number]);
  redirect("/app/applications");
}
