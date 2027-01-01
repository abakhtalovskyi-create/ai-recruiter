import { COUNTRIES } from "@air/core";

let map: Map<string, string> | undefined;
/** "Europe/Lisbon" → "PT". Old names of a zone ("Europe/Kiev") are put into the current ones first. */
export function countryOfZone(tz: string): string | null {
  if (!map) {
    map = new Map();
    for (const c of COUNTRIES) {
      const l = new Intl.Locale(`und-${c}`) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };
      for (const z of l.getTimeZones?.() ?? l.timeZones ?? []) if (!map.has(z)) map.set(z, c);
    }
  }
  const same = () => { try { return new Intl.DateTimeFormat("en", { timeZone: tz }).resolvedOptions().timeZone; } catch { return ""; } };
  return map.get(tz) ?? map.get(same()) ?? null;
}
