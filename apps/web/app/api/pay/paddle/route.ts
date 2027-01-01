import { NextResponse } from "next/server";
import { REFUND_DAYS, applyPaddle, mailAfterPayment, verifyPaddle } from "@air/db";
import { sql } from "@/lib/db";
import { payConfig } from "@/lib/pay";

/** Paddle's webhook. The signature covers the raw body, so it is read before any parsing. Anything but 200 is sent again. */
export async function POST(req: Request) {
  const cfg = payConfig().paddle;
  if (!cfg) return NextResponse.json({ error: "payments off" }, { status: 404 });
  const raw = await req.text();
  if (raw.length > 500_000 || !verifyPaddle(raw, req.headers.get("paddle-signature"), cfg.secret)) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  const applied = await applyPaddle(sql, JSON.parse(raw));
  // The payment is already recorded; a letter that failed to queue must not make Paddle repeat it.
  try { await mailAfterPayment(sql, applied, process.env.APP_URL ?? "", REFUND_DAYS); } catch (e) { console.error("receipt", applied.orderId, e); }
  return NextResponse.json({ ok: true });
}
