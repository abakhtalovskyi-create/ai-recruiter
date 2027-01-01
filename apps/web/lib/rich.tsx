import { Fragment, type ReactNode } from "react";
import type { W } from "./t";

type Part = ReactNode | ((inside: ReactNode) => ReactNode);

/**
 * A translated sentence with something inside it: rich(t, "Read the <a>terms</a>", { a: (c) => <a href="/terms">{c}</a> }).
 * The whole sentence stays one message, so a translator can move the link where their language wants it.
 */
export function rich(t: W, message: string, parts: Record<string, Part> = {}): ReactNode {
  const plain: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(parts)) {
    if (typeof v === "string" || typeof v === "number") plain[k] = v;
    else if (typeof v !== "function") plain[k] = v == null || typeof v === "boolean" ? "" : `\u0001${k}\u0002`;
  }
  const draw = (s: string): ReactNode[] => s.split(/(<(\w+)>[^]*?<\/\2>|\u0001\w+\u0002)/).filter((_, i) => i % 3 !== 2).map((x, i) => {
    if (x.startsWith("\u0001")) return <Fragment key={i}>{parts[x.slice(1, -1)] as ReactNode}</Fragment>;
    const tag = /^<(\w+)>([^]*)<\/\1>$/.exec(x), f = tag && parts[tag[1]!];
    return typeof f === "function" ? <Fragment key={i}>{f(<>{draw(tag![2]!)}</>)}</Fragment> : x;
  });
  return <>{draw(t(message, plain))}</>;
}
