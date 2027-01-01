/**
 * Texts that a language still lacks, ready to translate, and the ones it no longer needs:
 *   pnpm tsx scripts/i18n.ts uk
 * A new language: copy packages/core/src/i18n/uk.ts, translate the right-hand side, add a line to LOCALES.
 */
import { join } from "node:path";
import { CATALOGUES, isLocale } from "../packages/core/src/index.js";
import { messagesInCode } from "../packages/core/test/messages.js";

const locale = process.argv[2] ?? "uk";
const own: Record<string, string> = isLocale(locale) ? CATALOGUES[locale] : {}, code = messagesInCode(join(import.meta.dirname, ".."));
for (const [m, file] of code) if (!(m in own)) console.log(`  ${JSON.stringify(m)}: "", // ${file}`);
const extra = Object.keys(own).filter((m) => !code.has(m));
if (extra.length) console.log(`\nNot used any more:\n${extra.join("\n")}`);
