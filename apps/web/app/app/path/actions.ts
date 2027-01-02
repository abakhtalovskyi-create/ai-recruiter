"use server";
import { revalidatePath } from "next/cache";
import { ROLE_CHOICES, levelDown, marketOf, measure, readNeed } from "@air/core";
import { llmMode } from "@air/core/src/llm/claude-cli";
import { type Claim, type NoPromise, askAnalysis, claimGuarantee, doStep, ensureProfile, foundJob, giveGuarantee, journeyOf, loadProfile, notFound, pauseJourney, savePreferences, saveNeed, startJourney, stopSubscription, viewJourney } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { confirmedOnly } from "@/lib/draft";
import { getT, here } from "@/lib/i18n";
import { currentJobs } from "@/lib/jobs";
import { myAnalysis, ownMarket, weeksFor, widthOf } from "@/lib/path";
import { payConfig } from "@/lib/pay";

const fresh = () => revalidatePath("/app", "layout");

export async function saveNeedNow(form: FormData): Promise<{ error?: string }> {
  const t = await getT(), user = await requireUser();
  const need = readNeed({ why: form.get("why"), by: form.get("by"), hours: form.get("hours"), open: form.get("open"), matters: form.getAll("matters"), never: form.get("never") });
  if (!need) return { error: t("Choose what comes closest: why now?") };
  await ensureProfile(sql, user.id);
  await saveNeed(sql, user.id, need);
  fresh();
  return {};
}

/** keep: the occupation they have. add: one more title beside it. switch: another occupation, with a new date. */
export async function goNow(how: "keep" | "add" | "switch", role?: string): Promise<{ error?: string }> {
  const t = await getT(), user = await requireUser(), [p, { country }, j] = await Promise.all([loadProfile(sql, user.id), here(), journeyOf(sql, user.id)]);
  if (!p?.targetRoles.length || !["keep", "add", "switch"].includes(how)) return { error: t("Name at least one job title.") };
  const v = j?.status === "active" ? await viewJourney(sql, user.id) : null;
  if (v?.over && v.j.guaranteed && v.score.counted >= v.score.needed) return { error: t("Ask for your money back first, then begin a new plan.") };
  let now = p;
  if (how !== "keep") {
    if (!ROLE_CHOICES.some((f) => f.roles.includes(role ?? ""))) return { error: t("Choose a direction from the list.") };
    now = how === "add" ? { ...p, targetRoles: [...new Set([...p.targetRoles.slice(0, 4), role!])] } : { ...p, targetRoles: [role!], seniority: levelDown(p.seniority), salaryFloor: undefined };
    // The promise was given for a market with enough jobs, so it does not move to one without them.
    if (how === "switch" && j?.guaranteed && j.status === "active" && marketOf(measure(confirmedOnly(now), role!, await currentJobs(), new Date()).jobs) !== "enough") return { error: t("There are too few jobs in this direction for the guarantee. You can add it beside your own.") };
    await savePreferences(sql, user.id, now);
  }
  // One more title beside the old one widens the search and leaves the date where it is.
  if (j?.status === "talk" || (j?.status === "active" && (how === "switch" || v?.over))) {
    const changed = how === "switch", main = now.targetRoles[0]!;
    await startJourney(sql, user.id, { role: main, changed, width: widthOf(now), weeks: weeksFor(p, main, country, changed) });
  }
  fresh();
  return {};
}

/** A new deep read: when something has changed, or after four weeks. */
export async function analyseAgain(): Promise<boolean> {
  const user = await requireUser(), [p, j] = await Promise.all([loadProfile(sql, user.id), journeyOf(sql, user.id)]);
  if (!p || !j || llmMode() === "none" || (await myAnalysis(p, j.need))?.mayAsk !== "yes") return false;
  const ok = await askAnalysis(sql, p, j.need);
  fresh();
  return ok;
}

export async function stepNow(n: number, note: string): Promise<boolean> {
  const user = await requireUser(), ok = await doStep(sql, user.id, Number(n), String(note));
  fresh();
  return ok;
}
export async function pauseNow(on: boolean): Promise<boolean> {
  const user = await requireUser(), ok = await pauseJourney(sql, user.id, !!on);
  fresh();
  return ok;
}
export async function foundNow(): Promise<boolean> {
  const user = await requireUser(), ok = await foundJob(sql, user.id);
  fresh();
  return ok;
}
export async function notFoundNow(): Promise<boolean> {
  const user = await requireUser(), ok = await notFound(sql, user.id);
  fresh();
  return ok;
}

export async function promiseNow(): Promise<NoPromise | null> {
  const user = await requireUser(), [p, { country }, j] = await Promise.all([loadProfile(sql, user.id), here(), journeyOf(sql, user.id)]);
  if (!p || !j?.role) return "no_journey";
  const r = await giveGuarantee(sql, user.id, { country, jobs: (await ownMarket(p)).jobs, weeks: weeksFor(p, j.role, country, j.changed), width: widthOf(p) });
  fresh();
  return r;
}
/** Asks for the money, and turns the renewal off in the same press: nobody pays on while waiting for a refund. */
export async function claimNow(): Promise<Claim> {
  const user = await requireUser(), r = await claimGuarantee(sql, user.id);
  if (r === "ok") await stopSubscription(sql, payConfig(), user.id);
  fresh();
  return r;
}
