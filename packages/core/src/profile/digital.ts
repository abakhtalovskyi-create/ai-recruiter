import { readTitle, wholeWords } from "./roles.js";

/** The title says sales or support, the work is on the road or in a shop: Stone and Despegar hire hundreds of them in Brazil, Enpal and SumUp in Germany. */
const ON_FEET = wholeWords("(?:comercial|vendas|vendedor\\p{L}*) extern\\p{L}*|agente stone|cnh|shopping|loja|au[sß]+endienst|t[uü]r zu t[uü]r|door[- ]to[- ]door|field sales (?:executive|representative|rep|agent|territory manager)|in[- ]store|store (?:manager|associate)|retail (?:associate|assistant|salesperson)|warehouse (?:worker|associate|operative)|courier|(?:delivery|truck|van|bus) driver|barista");

/** Engineers of things one can touch. With "software" in the title they are ours again. */
const HARDWARE = wholeWords("mechanical|electrical|electronics?|avionics|propulsion|structur(?:al|es)|civil|manufacturing|process engineer\\p{L}*|industrial|supplier|thermal|fluids?|hvac|chemical|battery|batteries|optical|optics|rf|antenna|harness|facilit(?:y|ies)|maintenance|construction|weld\\p{L}*|pcb|asic|rtl|silicon|semiconductor|power electronics|field service|launch|vehicle|machinist|technician|tooling|materials?|composites?|aerodynamics?|gnc|photovoltaic|solar|energy storage|data center|datacenter");

/** Work done at a computer that our people look for. Company boards also hire cooks, couriers and electricians. */
export function isDigital(title: string): boolean {
  if (ON_FEET.test(title)) return false;
  const r = readTitle(title);
  if (r.software) return true;
  // "Avionics Test Engineer" and "Mechanical Designer" look like our testers and designers, but are not.
  const ours = [...r.roles.keys()].filter((k) => k !== "qa" && k !== "design").length > 0;
  return ours || ((r.dev || r.roles.size > 0) && !HARDWARE.test(title));
}
