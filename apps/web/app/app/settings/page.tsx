import type { Metadata } from "next";
import Link from "next/link";
import { linkToken } from "@air/db";
import { Contact } from "@/components/offer";
import { Submit } from "@/components/client";
import { Flash } from "@/components/toast";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { myAccess, paidUntil } from "@/lib/pay";
import { longDay } from "@/lib/ui";
import { deleteMe, newPassword, stopTelegram } from "../../actions";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";
import { WaysForm } from "@/components/ways";
import { countryList } from "@/lib/cv-view";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("Settings") });
const DONE = { password: msg("The password is changed. You’ll have to log in again on other devices."), telegram: msg("Telegram is disconnected.") };

export default async function Settings({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const t = await getT();
  const user = await requireUser();
  const { done, error } = await searchParams;
  const [tg] = await sql`select telegram_chat_id from profiles where user_id = ${user.id}`;
  const a = await myAccess(user.id);
  const bot = process.env.TELEGRAM_BOT_USERNAME, secret = process.env.TELEGRAM_LINK_SECRET;
  return (
    <div className="page slim">
      <Flash text={error ? errorText(t, error) : !!done && t(DONE[done as keyof typeof DONE])} bad={!!error} />
      <div className="head"><div><h1>{t("Settings")}</h1><p className="muted">{user.email}</p></div></div>
      <div className="lines">
        <section className="line"><span><b>Telegram</b><p className="muted">{tg?.telegram_chat_id ? (a.plan === "free" ? t("Connected. Up to five of the best jobs come every Monday.") : t("Connected. New jobs come at 9:00 your time, and so do reminders about applications.")) : bot && secret ? t("New jobs and reminders about applications, right in the messenger.") : t("The bot isn’t running yet. Once it is, you’ll be able to connect it here.")}</p></span>
          {tg?.telegram_chat_id ? <form action={stopTelegram}><button className="btn ghost sm">{t("Disconnect")}</button></form> : bot && secret ? <a className="btn sm" href={`https://t.me/${bot}?start=${linkToken(user.id, secret)}`} target="_blank" rel="noopener noreferrer">{t("Connect")}</a> : null}</section>
        <section className="line"><span><b>{t("Subscription")}</b><p className="muted">{a.plan === "beta" ? t("While we are testing, everything is open for free.") : a.plan === "paid" ? (a.sub?.status === "active" && a.sub.nextChargeAt ? t("Renews on {nextChargeAt}.", { nextChargeAt: longDay(t, a.sub.nextChargeAt) }) : t("Works until {a}, nothing will be charged after that.", { a: paidUntil(t, a) })) : t("The free plan, {freeLeft} of 3 letters left.", { freeLeft: a.freeLeft })}</p></span><Link className="btn ghost sm" href="/app/billing">{a.plan === "paid" ? t("Manage") : t("Have a look")}</Link></section>
        <section className="line"><span><b>{t("My data")}</b><p className="muted">{t("Everything we keep about you, in one JSON file.")}</p></span><a className="btn ghost sm" href="/api/me/export">{t("Download")}</a></section>
      </div>

      <section className="part"><h2>{t("Language, time and country")}</h2><p className="muted">{t("Letters and lists come in this language and at 9:00 by this clock.")}</p>
        <WaysForm v={{ tz: t.tz, country: user.country }} zones={[...new Set([t.tz, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort()} places={countryList(t)} /></section>

      <form action={newPassword} className="part">
        <h2>{t("Change password")}</h2><p className="muted">{t("You’ll have to log in again on other devices.")}</p>
        <div className="grid2">
          <div><label htmlFor="current" style={{ marginTop: 0 }}>{t("Current password")}</label><input id="current" name="current" type="password" required autoComplete="current-password" /></div>
          <div><label htmlFor="password" style={{ marginTop: 0 }}>{t("New password")}</label><input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" /></div>
        </div>
        <div style={{ marginTop: 16 }}><Submit className="btn ghost">{t("Change password")}</Submit></div>
      </form>

      <section className="part">
        <h2>{t("Delete account")}</h2>
        <details>
          <summary>{t("Delete the account and all data")}</summary>
          <form action={deleteMe}>
            <p style={{ marginTop: 12 }}>{rich(t, "Your CV, profile, facts, applications and texts will be gone. They can’t be brought back.{Link}", { Link: a.plan === "paid" && a.until && <>{rich(t, "<b>Access paid until {a} will be lost{active}.</b> If you want your money back, do that first under <a2>Subscription</a2>.", { b: (c) => <b>{c}</b>, a: paidUntil(t, a), active: a.sub?.status === "active" && t(", and we’ll turn renewal off"), a2: (c) => <Link href="/app/billing">{c}</Link> })}</> })}</p>
            <label htmlFor="confirm">{t("To confirm, type DELETE")}</label>
            <input id="confirm" name="confirm" type="text" required autoComplete="off" />
            <div style={{ marginTop: 14 }}><Submit className="btn danger" busy={t("Deleting…")}>{t("Delete everything")}</Submit></div>
          </form>
        </details>
      </section>
      <Contact />
    </div>
  );
}
