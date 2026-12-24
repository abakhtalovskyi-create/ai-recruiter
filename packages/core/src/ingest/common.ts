import type { Job, Salary, Workplace } from "../types.js";

export type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>;

export interface BoardRef {
  /** Board token / site name in the ATS, e.g. "stripe". */
  board: string;
  /** Display name; defaults to the board token. */
  company?: string;
}

export class SourceError extends Error {
  constructor(public source: string, public board: string, public status: number, msg: string) {
    super(`${source}:${board} ${status} ${msg}`);
  }
}

export function guessWorkplace(...hints: (string | undefined | null | boolean)[]): Workplace {
  const s = hints.filter((h) => typeof h === "string").join(" ").toLowerCase();
  if (/\bhybrid\b/.test(s)) return "hybrid";
  if (/\bremote\b|\banywhere\b|\bdistributed\b/.test(s)) return "remote";
  if (/\bon-?site\b|\bin[- ]office\b/.test(s)) return "onsite";
  return "unknown";
}

const PER_YEAR: Record<string, number> = { year: 1, yearly: 1, annual: 1, month: 12, monthly: 12, week: 52, day: 260, hour: 2080, hourly: 2080 };

export function yearly(amount: number | undefined, interval: string | undefined): number | undefined {
  if (amount == null || !Number.isFinite(amount)) return undefined;
  const key = (interval ?? "year").toLowerCase().replace(/^per[- ]/, "").replace(/-salary$/, "");
  const k = Object.keys(PER_YEAR).find((p) => key.includes(p));
  return Math.round(amount * (k ? PER_YEAR[k]! : 1));
}

/** Pulls "$150,000 - $190,000" / "€60k–80k" style ranges out of free text. */
export function salaryFromText(text: string): Salary | undefined {
  const m = text.match(/([$€£])\s?(\d{2,3}(?:[,.]\d{3})+|\d{2,3}\s?[kK])\s*(?:-|–|—|to)\s*[$€£]?\s?(\d{2,3}(?:[,.]\d{3})+|\d{2,3}\s?[kK])/);
  if (!m) return undefined;
  const num = (s: string) => (/k$/i.test(s.trim()) ? parseInt(s, 10) * 1000 : parseInt(s.replace(/[,.]/g, ""), 10));
  const currency = { $: "USD", "€": "EUR", "£": "GBP" }[m[1] as "$" | "€" | "£"];
  const min = num(m[2]!), max = num(m[3]!);
  if (min < 10000 || max < min) return undefined;
  return { min, max, currency, period: "year" };
}

export function jobId(source: string, board: string, externalId: string): string {
  return `${source}:${board}:${externalId}`;
}

export type Adapter = (ref: BoardRef, fetch: Fetch) => Promise<Job[]>;
