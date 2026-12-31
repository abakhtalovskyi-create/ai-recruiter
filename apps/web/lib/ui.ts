import { plural } from "@air/core";

const TZ = "Europe/Kyiv";
export const day = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("uk-UA", { timeZone: TZ, day: "numeric", month: "long" }) : "немає";
export const fullDay = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("uk-UA", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }) : "немає";
export const dayTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("uk-UA", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "ще не було";

/** 31 січня 2027 */
export const longDay = (d: Date | string) => new Date(d).toLocaleDateString("uk-UA", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }).replace(/\s*р\.?$/, "");
/** 1 193, with a space that does not break. */
export const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0");
/** The sign after the number: in front of a heavy numeral it reads as a crossed-out price. */
export const uah = (n: number) => `${num(n)}\u00a0₴`;

export function ago(d: Date | string | null | undefined, now = Date.now()): string {
  if (!d) return "ніколи";
  const m = Math.max(0, Math.floor((now - new Date(d).getTime()) / 60_000));
  if (m < 1) return "щойно";
  if (m < 60) return `${m} хв тому`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} год тому`;
  const n = Math.floor(h / 24);
  return `${n} ${plural(n, "день", "дні", "днів")} тому`;
}

export const APP_STATUS: Record<string, string> = {
  submitted: "Подано", viewed: "Переглянули", screen: "Скринінг", interview: "Інтерв’ю", final: "Фінал",
  offer: "Офер", rejected: "Відмова", ghosted: "Без відповіді", withdrawn: "Відкликано",
};
export const CV_STATUS: Record<string, string> = {
  uploaded: "завантажено", parsed: "чекає на розбір", processing: "розбираємо", extracted: "розібрано", confirmed: "підтверджено", failed: "не вдалося розібрати",
};
export const SENIORITY: Record<string, string> = {
  intern: "Intern", junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead", staff: "Staff", manager: "Менеджер", principal: "Principal", director: "Директор",
};
export const SOURCE: Record<string, string> = { djinni: "Djinni", dou: "DOU", jooble: "Jooble" };
export const RESPONSE: Record<string, string> = { "Very high": "дуже активно", High: "активно", Medium: "середньо", Low: "рідко" };
export const WORKPLACE: Record<string, string> = { remote: "Віддалено", hybrid: "Гібрид", onsite: "Офіс", unknown: "Формат не вказано" };
export const ORDER_STATUS: Record<string, string> = { created: "не завершено", approved: "оплачено", declined: "відхилено", refunded: "повернено", expired: "прострочено" };

/** Yearly figures shown the way UA boards do: dollars a month. */
export function salary(s?: { min?: number; max?: number; currency?: string }): string | null {
  if (!s || (!s.min && !s.max)) return null;
  const sign = s.currency === "USD" || !s.currency ? "$" : `${s.currency} `;
  const f = (v?: number) => (v ? `${sign}${Math.round(v / 12).toLocaleString("uk-UA")}` : "");
  return s.min && s.max && s.min !== s.max ? `${f(s.min)}–${f(s.max)} на місяць` : `${s.min ? "" : "до "}${f(s.min ?? s.max)} на місяць`;
}
/** The day the terms and the privacy page last changed. */
export const EDITION = "31 грудня 2026";
