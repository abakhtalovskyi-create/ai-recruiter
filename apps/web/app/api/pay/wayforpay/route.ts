import { NextResponse } from "next/server";
import { type WfpCallback, applyCallback, callbackAnswer, verifyCallback } from "@air/db";
import { sql } from "@/lib/db";
import { wfpConfig } from "@/lib/pay";

/** WayForPay serviceUrl: verify the signature, apply, answer "accept" so it stops retrying. */
export async function POST(req: Request) {
  const cfg = wfpConfig();
  if (!cfg) return NextResponse.json({ error: "payments off" }, { status: 404 });
  // WayForPay posts JSON, sometimes as the only key of a form body.
  const raw = await req.text();
  let body: WfpCallback;
  try { body = JSON.parse(raw); } catch {
    try { body = JSON.parse(Object.keys(Object.fromEntries(new URLSearchParams(raw)))[0] ?? ""); } catch { return NextResponse.json({ error: "bad body" }, { status: 400 }); }
  }
  if (!verifyCallback(cfg, body)) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  await applyCallback(sql, body);
  return NextResponse.json(callbackAnswer(cfg.secret, body.orderReference));
}
