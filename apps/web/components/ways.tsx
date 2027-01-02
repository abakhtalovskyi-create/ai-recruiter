"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { LOCALES, type Locale, makeT, msg } from "@air/core/src/i18n/t";
import type { PayCurrency } from "@air/core/src/prices";
import { saveWaysNow } from "@/app/actions";
import { makeW } from "@/lib/t";
import { useT } from "./i18n";
import { Icon } from "./icons";
import { useToast } from "./toast";

const keep = (name: string, v: string) => { document.cookie = `${name}=${encodeURIComponent(v)};path=/;max-age=31536000;samesite=lax`; };
/** The same page in another language: "/uk/how" and "/how". */
const addressIn = (l: Locale, path: string) => makeW(makeT(l, {}), "UTC").to(path.replace(/^\/[a-z]{2}(?=\/|$)/, (p) => (p.slice(1) in LOCALES ? "" : p)) || "/");

/** Every language calls itself by its own name, so nobody has to read a foreign one to find theirs. */
export function Languages({ others }: { /** Only the ones not in use, for the narrow header. */ others?: boolean }) {
  const t = useT(), path = usePathname();
  return (
    <span className={`langs ${others ? "wide" : ""}`} role="group" aria-label={t("Language")}>{(Object.keys(LOCALES) as Locale[]).filter((l) => !others || l !== t.locale).map((l) => (
      // A whole page load: the words, the address and the page's own language change together.
      <a key={l} href={addressIn(l, path)} lang={l} hrefLang={l} aria-current={l === t.locale ? "true" : undefined} onClick={() => keep("air_lang", l)}>{LOCALES[l].name}</a>))}
    </span>
  );
}

const OFFER: Record<Locale, { text: string; go: string }> = { en: { text: "This site is available in English.", go: "Read in English" }, uk: { text: "Цей сайт є українською.", go: "Читати українською" } };
/** The browser prefers another language we have: we say so and change nothing by ourselves. */
export function LanguageOffer({ prefers }: { prefers: Locale }) {
  const path = usePathname(), t = useT(), [on, setOn] = useState(true);
  if (!on || prefers === t.locale) return null;
  return (
    <div className="lang-offer" lang={prefers}><span>{OFFER[prefers].text} <a href={addressIn(prefers, path)} onClick={() => keep("air_lang", prefers)}>{OFFER[prefers].go}</a></span>
      <button type="button" aria-label={t("Close")} onClick={() => { keep("air_lang", t.locale); setOn(false); }}>×</button></div>
  );
}

/** Tells the server which clock the reader lives by. Dates on the next page are already theirs. */
export function Clock() {
  useEffect(() => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z && !document.cookie.includes("air_tz=")) keep("air_tz", z); }, []);
  return null;
}

const SIGN: Record<PayCurrency, string> = { USD: msg("In dollars, $"), UAH: msg("In hryvnias, ₴") };
/** Shown only where both can be paid. */
export function Currency({ c, choice }: { c: PayCurrency; choice: PayCurrency[] }) {
  const t = useT(), router = useRouter(), [busy, start] = useTransition();
  return (
    <div className="switch" role="group" aria-label={t("Currency")} aria-busy={busy}>{choice.map((x) => (
      <button key={x} type="button" aria-pressed={x === c} onClick={() => { keep("air_currency", x); start(() => router.refresh()); }}>{t(SIGN[x])}</button>))}
    </div>
  );
}

/** Language, clock and country, each saved the moment it is changed. */
export function WaysForm({ v, zones, places }: { v: { tz: string; country: string | null }; zones: string[]; places: [string, string][] }) {
  const t = useT(), router = useRouter(), toast = useToast(), [busy, start] = useTransition();
  const save = (w: { locale?: string; tz?: string; country?: string }) => start(async () => {
    const ok = await saveWaysNow(w).then(() => true, () => false);
    if (!ok) { toast(t("We couldn’t save it. Check your internet connection."), { bad: true }); return; }
    if (w.locale) { keep("air_lang", w.locale); location.reload(); return; }
    toast(t("Saved")); router.refresh();
  });
  return (
    <div className="grid2 ways" aria-busy={busy}>
      <div><label htmlFor="locale">{t("Language")}</label><select id="locale" defaultValue={t.locale} onChange={(e) => save({ locale: e.target.value })}>{(Object.keys(LOCALES) as Locale[]).map((l) => <option key={l} value={l}>{LOCALES[l].name}</option>)}</select></div>
      <div><label htmlFor="country">{t("Country you live in")}</label><select id="country" defaultValue={v.country ?? ""} onChange={(e) => save({ country: e.target.value })}>{!v.country && <option value="">{t("Not chosen")}</option>}{places.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
      <div><label htmlFor="tz">{t("Time zone")}</label><select id="tz" defaultValue={v.tz} onChange={(e) => save({ tz: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select></div>
    </div>
  );
}

/** One tap to the next language, for the side menu. Saved in the account, so it holds on every device. */
export function LangButton() {
  const t = useT(), toast = useToast(), [busy, start] = useTransition(), all = Object.keys(LOCALES) as Locale[], next = all[(all.indexOf(t.locale) + 1) % all.length]!;
  return <button type="button" lang={next} disabled={busy} onClick={() => start(async () => {
    if (!(await saveWaysNow({ locale: next }).then(() => true, () => false))) { toast(t("We couldn’t save it. Check your internet connection."), { bad: true }); return; }
    keep("air_lang", next); location.reload();
  })}><Icon name="globe" /><span>{LOCALES[next].name}</span></button>;
}
