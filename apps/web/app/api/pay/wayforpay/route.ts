import { NextResponse } from "next/server";
import { REFUND_DAYS, type WfpCallback, applyCallback, callbackAnswer, mailAfterPayment, verifyCallback, verifyRuleNote } from "@air/db";
import { sql } from "@/lib/db";
import { payConfig } from "@/lib/pay";

/** WayForPay serviceUrl: verify the signature, apply, answer "accept" so it stops retrying. */
export async function POST(req: Request) {
  const cfg = payConfig().wfp;
  if (!cfg) return NextResponse.json({ error: "payments off" }, { status: 404 });
  // WayForPay posts JSON, sometimes as the only key of a form body.
  const raw = await req.text();
  let body: WfpCallback;
  try { body = JSON.parse(raw); } catch {
    try { body = JSON.parse(Object.keys(Object.fromEntries(new URLSearchParams(raw)))[0] ?? ""); } catch { return NextResponse.json({ error: "bad body" }, { status: 400 }); }
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "bad body" }, { status: 400 });
  // News about the recurring rule itself: the hourly check reads its real state.
  if (!verifyCallback(cfg, body)) return verifyRuleNote(cfg, body as unknown as Record<string, unknown>) ? NextResponse.json(callbackAnswer(cfg.secret, body.orderReference)) : NextResponse.json({ error: "bad signature" }, { status: 400 });
  const applied = await applyCallback(sql, body);
  // The payment is already recorded; a letter that failed to queue must not make the bank repeat it.
  try { await mailAfterPayment(sql, applied, process.env.APP_URL ?? "", REFUND_DAYS); } catch (e) { console.error("receipt", body.orderReference, e); }
  return NextResponse.json(callbackAnswer(cfg.secret, body.orderReference));
}
