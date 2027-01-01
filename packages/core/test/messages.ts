import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const DIRS = ["packages/core/src", "packages/db/src", "apps/web/app", "apps/web/components", "apps/web/lib", "apps/worker/src", "apps/bot/src"];
/** The text the function gets: t("…"), msg("…"), rich(t, "…"). */
const PLACE: Record<string, number> = { t: 0, msg: 0, rich: 1 };

/** Every message the code can show, with the file it is in. */
export function messagesInCode(root: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const dir of DIRS) for (const f of readdirSync(join(root, dir), { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(f) || /\.test\./.test(f)) continue;
    const path = join(dir, f), src = ts.createSourceFile(f, readFileSync(join(root, path), "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (n: ts.Expression | undefined): void => {
      if (!n) return;
      if (ts.isStringLiteralLike(n)) out.set(n.text, path);
      else if (ts.isConditionalExpression(n)) { add(n.whenTrue); add(n.whenFalse); }
      else if (ts.isParenthesizedExpression(n)) add(n.expression);
    };
    const walk = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text in PLACE) add(n.arguments[PLACE[n.expression.text]!]);
      // Page titles: (await getT())("…")
      else if (ts.isCallExpression(n) && ts.isParenthesizedExpression(n.expression) && /^\(await getT\(\)\)$/.test(n.expression.getText())) add(n.arguments[0]);
      else if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "pageMeta") add(n.arguments[0]);
      ts.forEachChild(n, walk);
    };
    walk(src);
  }
  return out;
}

/** Names a message needs: {n}, <b>, but not the word inside one{job}. A translation must use the same ones. */
export const names = (m: string): string => [...new Set([...[...m.matchAll(/(?<!one|few|many|other|=\d)\{(\w+)[,}]/g)].map((x) => x[1]!), ...[...m.matchAll(/<(\w+)>/g)].map((x) => `<${x[1]}>`)])].sort().join(" ");
