"use client";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "./i18n";

interface PaddleJs { Environment: { set(e: "sandbox"): void }; Initialize(o: { token: string; eventCallback?: (e: { name?: string }) => void }): void; Checkout: { open(o: object): void } }
declare global { interface Window { Paddle?: PaddleJs } }

/** The card form itself lives in Paddle's frame: we never see the card. Money is recorded only when Paddle tells our server. */
export function Checkout({ token, sandbox, txn, order, locale, email }: { token: string; sandbox: boolean; txn: string; order: string; locale: string; email: string }) {
  const t = useT(), router = useRouter(), [state, setState] = useState<"load" | "open" | "broken">("load");
  const back = `/app/billing?order=${encodeURIComponent(order)}`;
  useEffect(() => { const h = setTimeout(() => setState((s) => (s === "load" ? "broken" : s)), 15_000); return () => clearTimeout(h); }, []);
  const start = () => {
    const p = window.Paddle;
    if (!p) return setState("broken");
    if (sandbox) p.Environment.set("sandbox");
    p.Initialize({ token, eventCallback: (e) => { if (e.name === "checkout.loaded") setState("open"); if (e.name === "checkout.error") setState("broken"); if (e.name === "checkout.completed") router.replace(back); } });
    p.Checkout.open({ transactionId: txn, customer: { email }, settings: { displayMode: "inline", frameTarget: "paddle-frame", frameInitialHeight: 450, frameStyle: "width:100%;min-width:312px;background:transparent;border:none", locale, theme: "light", allowLogout: false } });
  };
  return (
    <>
      <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onReady={start} onError={() => setState("broken")} />
      {state === "load" && <p className="muted" role="status">{t("Opening the payment page…")}</p>}
      {state === "broken" && <p className="notice error" role="alert">{t("The payment form didn’t open. A blocker in your browser may be stopping it. Nothing has been charged.")} <a href={back}>{t("Back to the subscription")}</a></p>}
      <div className="paddle-frame" />
    </>
  );
}
