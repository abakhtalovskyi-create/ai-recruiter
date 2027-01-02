/**
 * Makes an account an administrator, creating it when it does not exist, and prints a
 * one-time link to set the password:
 *   docker compose exec web pnpm tsx scripts/admin.ts you@example.com
 *   ... --lang uk  the panel and the link in Ukrainian, unless the person chose a language already
 *   ... --remove   takes the role away
 */
import { randomBytes } from "node:crypto";
import { DEFAULT_LOCALE, isLocale } from "../packages/core/src/index.js";
import { connect, createReset, register, saveWays, setAdmin, voiceOf, waysOf } from "../packages/db/src/index.js";

const [email, flag, lang] = process.argv.slice(2);
if (!email?.includes("@")) { console.error("Usage: scripts/admin.ts <email> [--remove | --lang uk]"); process.exit(1); }
const sql = connect();
if (flag === "--remove") {
  console.log((await setAdmin(sql, email, false)) ? `${email} is no longer an admin.` : "No such account.");
} else {
  // Nobody proves they own an email here, so whoever registered it first loses the password too.
  const made = await register(sql, email, randomBytes(24).toString("base64url"));
  const id = (await setAdmin(sql, email, true))!;
  if (!made.ok) await sql`update auth.users set session_version = session_version + 1, password_hash = null, blocked_at = null where id = ${id}`;
  if (flag === "--lang" && isLocale(lang) && !(await waysOf(sql, id)).locale) await saveWays(sql, id, { locale: lang });
  const { locale } = (await voiceOf(sql, id)).t;
  console.log(`${email} is an admin. Set the password within 24 hours:\n${process.env.APP_URL ?? "http://localhost:3000"}${locale === DEFAULT_LOCALE ? "" : `/${locale}`}/reset?token=${await createReset(sql, id)}`);
}
await sql.end();
