"use server";
import { revalidatePath } from "next/cache";
import { type AskStatus, addFriend, ensureProfile, removeFriend, setAsked } from "@air/db";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getT } from "@/lib/i18n";

const fresh = () => revalidatePath("/app", "layout");

export async function addFriendNow(f: { name: string; company: string; from: string }): Promise<{ error?: string }> {
  const t = await getT(), user = await requireUser();
  await ensureProfile(sql, user.id);
  const r = await addFriend(sql, user.id, { name: String(f.name), company: String(f.company), from: f.from });
  if (r !== "ok") return { error: r === "full" ? t("The list is full. Remove those you won’t write to.") : t("We need a name and a company.") };
  fresh();
  return {};
}
export async function removeFriendNow(id: string): Promise<boolean> {
  const user = await requireUser(), ok = await removeFriend(sql, user.id, String(id));
  fresh();
  return ok;
}
export async function askedNow(id: string, status: AskStatus, jobId?: string): Promise<boolean> {
  const user = await requireUser(), ok = await setAsked(sql, user.id, String(id), status, jobId == null ? undefined : String(jobId));
  fresh();
  return ok;
}
