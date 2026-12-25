import "server-only";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";

/**
 * CV files. Supabase Storage private bucket "cv" when configured (service role key,
 * server side only); a local folder otherwise. Paths are `${userId}/${uploadId}-${name}`.
 */
const LOCAL = process.env.CV_DIR ?? join(process.cwd(), ".data", "cv");
const supa = () =>
  process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
    : null;

export async function putCv(path: string, bytes: Uint8Array, mime: string): Promise<void> {
  const s = supa();
  if (s) {
    const { error } = await s.storage.from("cv").upload(path, bytes, { contentType: mime, upsert: false });
    if (error) throw error;
    return;
  }
  const full = join(LOCAL, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function removeCvs(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const s = supa();
  if (s) { await s.storage.from("cv").remove(paths); return; }
  await Promise.all(paths.map((p) => rm(join(LOCAL, p), { force: true })));
}
