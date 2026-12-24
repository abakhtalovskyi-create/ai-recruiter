import { readFileSync } from "node:fs";
import type { Fetch } from "../src/index.js";

export const raw = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
export const fixture = (name: string) => JSON.parse(raw(name));

/** Fake fetch that serves fixtures by host and records URLs it was asked for. */
export function fakeFetch(routes: Record<string, unknown | number>): Fetch & { calls: string[] } {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    const body = key ? routes[key] : 404;
    if (typeof body === "number") return { ok: false, status: body, json: async () => ({}), text: async () => "" };
    return { ok: true, status: 200, json: async () => body, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) };
  }) as Fetch & { calls: string[] };
  f.calls = calls;
  return f;
}
