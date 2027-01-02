import type { Job, Salary, Workplace } from "../types.js";

export type Fetch = (url: string, headers?: Record<string, string>) => Promise<{ ok: boolean; status: number; headers?: { get(name: string): string | null }; json(): Promise<unknown>; text(): Promise<string> }>;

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

const HYBRID = /\bhybrid (?:role|work|working|position|model|schedule|environment|policy|setup|set-up|approach|basis|team|arrangement|workplace|culture)|\b(?:role|position|work|working|work model|we) (?:is|are|operates?)?\s*(?:an? )?\(?hybrid\b|(?:\b[1-4]|one|two|three|four)(?:\+|[-–]\s?\d| or more| to \w+)? (?:days?|times) (?:a|per|each|\/) ?week (?:in|from|at) (?:the|our|an?|one of our)|(?:in|at|from) (?:the|our) [\w ]{0,20}(?:office|hub|hq)s? (?:at least |a minimum of |for )?(?:[1-4]|one|two|three|four)(?:\+|[-–]\s?\d)? (?:days|times)|in[- ](?:office|person) (?:at least |a minimum of )?(?:[1-4]|one|two|three|four)(?:\+|[-–]\s?\d)? days|\b(?:[1-4]|two|three|four)(?:\+|[-–]\s?\d)? (?:days )?(?:in[- ]office|in[- ]person|onsite|on-site)|days? (?:in[- ]office|in the office|on-?site) (?:per|a|each) week/i;
const ONSITE = /\b(?:role|position|job) (?:is|will be|requires?)[\w ,-]{0,30}(?:on-?site|in[- ]office|in[- ]person|office[- ]based)|(?:five|5) days (?:a|per|each) week (?:in|from|at)|in[- ](?:office|person) (?:five|5) days|(?:fully|100%) (?:on-?site|in[- ]office|in[- ]person)/i;
const REMOTE = /\b(?:fully|100%|completely|permanently|entirely)[- ]remote|\b(?:role|position|job|opportunity) (?:is|can be|may be|will be)[\w ,-]{0,25}\bremote|\bremote[- ](?:role|position|job|opportunity|eligible|friendly role)|\bremote (?:within|in|from) (?:the )?(?:US|U\.S|United|UK|EU|Canada|India)/i;
/** What the fields of a posting keep silent about, its text often says: "3 days a week in our office". */
export const workplaceFromText = (text: string): Workplace => (HYBRID.test(text) ? "hybrid" : ONSITE.test(text) ? "onsite" : REMOTE.test(text) ? "remote" : "unknown");
/** The first hint that says something wins. */
export const firstKnown = (...w: Workplace[]): Workplace => w.find((x) => x !== "unknown") ?? "unknown";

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

/** "Future Openings", "Talent Pool": a place to leave a CV, not a job anyone is hired for now. */
export const isPool = (title: string): boolean => /\b(?:future (?:openings?|opportunit(?:y|ies)|roles?)|talent (?:pool|community|network)|career opportunities at|(?:open|general|spontaneous|unsolicited) application)\b/i.test(title);

export function jobId(source: string, board: string, externalId: string): string {
  return `${source}:${board}:${externalId}`;
}

export type Adapter = (ref: BoardRef, fetch: Fetch) => Promise<Job[]>;
