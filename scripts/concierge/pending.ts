/**
 * Concierge queue while there's no Claude API key in production:
 *   pnpm tsx scripts/concierge/pending.ts                         # list CVs waiting for a hand extraction
 *   pnpm tsx scripts/concierge/pending.ts show <uploadId>         # print the CV text
 *   pnpm tsx scripts/concierge/pending.ts apply <uploadId> <extraction.json>
 * "apply" saves the CvExtraction as the user's profile (facts unconfirmed: the user confirms them).
 */
import { readFileSync } from "node:fs";
import { CvExtraction, type Workplace, toProfile } from "../../packages/core/src/index.js";
import { connect, loadProfile, saveProfile, setCvExtraction } from "../../packages/db/src/index.js";

const [cmd, id, file] = process.argv.slice(2);
const sql = connect();
if (!cmd) {
  const rows = await sql`select u.id, u.file_name, u.created_at, length(u.text) as chars from cv_uploads u where u.status = 'parsed' order by u.created_at`;
  for (const r of rows) console.log(r.id, r.created_at.toISOString().slice(0, 16), r.file_name, `${r.chars} chars`);
  if (!rows.length) console.log("nothing waiting");
} else if (cmd === "show") {
  const [r] = await sql`select text from cv_uploads where id = ${id!}`;
  console.log(r?.text ?? "not found");
} else if (cmd === "apply") {
  const x = CvExtraction.parse(JSON.parse(readFileSync(file!, "utf8")));
  const [u] = await sql<{ user_id: string }[]>`select user_id from cv_uploads where id = ${id!}`;
  if (!u) throw new Error("upload not found");
  const prev = await loadProfile(sql, u.user_id);
  const prefs = prev?.workAuthorization.length
    ? { workplaces: prev.workplaces as Workplace[], workAuthorization: prev.workAuthorization, salaryFloor: prev.salaryFloor }
    : { workplaces: ["remote", "hybrid"] as Workplace[], workAuthorization: ["UA"] };
  await setCvExtraction(sql, id!, x);
  const p = await saveProfile(sql, toProfile(u.user_id, x, prefs), { cvUploadId: id });
  console.log(`saved ${p.facts.length} facts, ${p.skills.length} skills for user ${u.user_id}`);
}
await sql.end();
