/**
 * CV queue by hand, for when the worker has no model access (the admin panel does the same):
 *   pnpm tsx scripts/concierge/pending.ts                         # list CVs waiting for a hand extraction
 *   pnpm tsx scripts/concierge/pending.ts show <uploadId>         # print the CV text
 *   pnpm tsx scripts/concierge/pending.ts apply <uploadId> <extraction.json>
 * "apply" saves the CvExtraction as the user's profile (facts unconfirmed: the user confirms them).
 */
import { readFileSync } from "node:fs";
import { CvExtraction } from "../../packages/core/src/index.js";
import { applyExtraction, connect } from "../../packages/db/src/index.js";

const [cmd, id, file] = process.argv.slice(2);
const sql = connect();
if (!cmd) {
  const rows = await sql`select u.id, u.file_name, u.created_at, length(u.text) as chars from cv_uploads u where u.status in ('parsed','failed') and u.text is not null order by u.created_at`;
  for (const r of rows) console.log(r.id, r.created_at.toISOString().slice(0, 16), r.file_name, `${r.chars} chars`);
  if (!rows.length) console.log("nothing waiting");
} else if (cmd === "show") {
  const [r] = await sql`select text from cv_uploads where id = ${id!}`;
  console.log(r?.text ?? "not found");
} else if (cmd === "apply") {
  const x = CvExtraction.parse(JSON.parse(readFileSync(file!, "utf8")));
  const r = await applyExtraction(sql, id!, x);
  console.log(r ? `saved ${r.facts} facts, ${r.skills} skills` : "not applied: no such upload, or this person has a newer CV");
}
await sql.end();
