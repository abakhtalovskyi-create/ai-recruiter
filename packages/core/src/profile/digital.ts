import { readTitle } from "./roles.js";

/** Work done at a computer that our people look for. Company boards also hire cooks, couriers and electricians. */
export function isDigital(title: string): boolean {
  const r = readTitle(title);
  return r.roles.size > 0 || r.dev || r.software;
}
