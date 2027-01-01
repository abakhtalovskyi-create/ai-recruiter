import { readTitle, wholeWords } from "./roles.js";

/** The title says sales or support, the work is on the road or in a shop: Stone and Despegar hire hundreds of them in Brazil, Enpal and SumUp in Germany. */
const ON_FEET = wholeWords("(?:comercial|vendas|vendedor\\p{L}*) extern\\p{L}*|agente stone|cnh|shopping|loja|au[sß]+endienst|t[uü]r zu t[uü]r|door[- ]to[- ]door|field sales (?:executive|representative|rep|agent|territory manager)|in[- ]store|store (?:manager|associate)|retail (?:associate|assistant|salesperson)|warehouse (?:worker|associate|operative)|courier|(?:delivery|truck|van|bus) driver|barista");

/** Work done at a computer that our people look for. Company boards also hire cooks, couriers and electricians. */
export function isDigital(title: string): boolean {
  if (ON_FEET.test(title)) return false;
  const r = readTitle(title);
  return r.roles.size > 0 || r.dev || r.software;
}
