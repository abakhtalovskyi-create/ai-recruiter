import type { T } from "./i18n/t.js";

/**
 * What a subscription costs, in one place. A currency is a market: hryvnias through
 * WayForPay for Ukraine, dollars through Paddle for everywhere else. Prices are final,
 * tax included, and nobody pays a converted amount they did not see.
 */
export const PRICES = {
  UAH: { copilot_month: 399, months_3: 899 },
  USD: { copilot_month: 19, months_3: 45 },
} as const;
export type PayCurrency = keyof typeof PRICES;
export const isPayCurrency = (s: unknown): s is PayCurrency => typeof s === "string" && Object.hasOwn(PRICES, s);

/** "$19", "399 ₴": no cents when there are none. */
export function money(amount: number, currency: string, tag = "en-GB"): string {
  const whole = Number.isInteger(amount);
  try { return new Intl.NumberFormat(tag, { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(amount); }
  catch { return `${amount} ${currency}`; }
}
/** The three numbers every page with a price needs, already written for the reader. */
export const priceText = (t: T, c: PayCurrency) => ({ month: money(PRICES[c].copilot_month, c, t.tag), quarter: money(PRICES[c].months_3, c, t.tag), perMonth: money(Math.ceil(PRICES[c].months_3 / 3), c, t.tag) });
