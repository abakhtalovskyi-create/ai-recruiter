import "server-only";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";

/** CV files on our own disk (a Docker volume in production), outside the web root. Paths are `<userId>/<ts>-<name>`. */
const ROOT = normalize(process.env.CV_DIR ?? join(process.cwd(), ".data", "cv"));
const full = (path: string) => {
  const p = normalize(join(ROOT, path));
  if (!p.startsWith(ROOT + "/")) throw new Error("bad path");
  return p;
};

export async function putCv(path: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(full(path)), { recursive: true, mode: 0o700 });
  await writeFile(full(path), bytes, { mode: 0o600 });
}

/** Deletes one user's stored CV files (called when they delete their data). */
export async function removeCvs(paths: string[]): Promise<void> {
  await Promise.all(paths.map((p) => unlink(full(p)).catch(() => {})));
}
