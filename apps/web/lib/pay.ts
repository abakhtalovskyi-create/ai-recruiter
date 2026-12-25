import "server-only";
import type { WfpConfig } from "@air/db";

export function wfpConfig(): WfpConfig | null {
  const account = process.env.WFP_ACCOUNT, secret = process.env.WFP_SECRET, app = process.env.APP_URL;
  if (!account || !secret || !app) return null;
  return { account, secret, domain: new URL(app).hostname, serviceUrl: `${app}/api/pay/wayforpay`, returnUrl: `${app}/app/billing?done=1` };
}
