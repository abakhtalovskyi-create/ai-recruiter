import type { Metadata } from "next";
import Link from "next/link";
import { Checkout } from "@/components/checkout";
import { money } from "@air/core/src/prices";
import { planTitle } from "@air/db";
import { Logo } from "@/components/reply";
import { Spoken } from "@/components/spoken";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { payConfig } from "@/lib/pay";
import "../app.css";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Payment"), robots: { index: false } });

/** Paddle's own form opens here. It is the only page that loads somebody else's script: see next.config.ts. */
export default async function Pay({ searchParams }: { searchParams: Promise<{ _ptxn?: string; order?: string }> }) {
  const t = await getT(), { _ptxn: txn, order } = await searchParams, cfg = payConfig().paddle;
  const user = await requireUser(), [o] = txn && order ? await sql`select id, plan, amount, currency from orders where id = ${String(order)} and user_id = ${user.id} and provider_id = ${String(txn)}` : [];
  return (
    <Spoken><main className="checkout">
      <Link href="/app/billing" className="brand"><Logo /><span>{t("AI Recruiter")}</span></Link>
      <h1>{o ? `${planTitle(t, o.plan as string)}, ${money(o.amount as number, o.currency as string, t.tag)}` : t("Payment")}</h1>
      {cfg && o ? <Checkout token={cfg.clientToken} sandbox={cfg.sandbox} txn={String(txn)} order={o.id as string} locale={t.locale} email={user.email} />
        : <p className="notice">{t("This payment link is no longer valid.")} <Link href="/app/billing">{t("Choose again")}</Link></p>}
    </main></Spoken>
  );
}
