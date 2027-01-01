import { DEFAULT_LOCALE, type T, money } from "@air/core";
import type { Sql } from "./client.js";
import { voiceOf } from "./people.js";

/**
 * Letters are written to a table first and sent by the worker, so a page never waits for
 * the mail server and nothing is lost when it is down. Plain text: short, readable
 * everywhere, and nothing to track people with.
 */
export type MailKind = "reset" | "receipt" | "renewal_soon" | "renewal_failed" | "stopped" | "ending_soon" | "refund" | "cv_ready";
export interface Mail { subject: string; body: string }
export interface Seller { name: string; code: string; address: string; email: string; telegram?: string; phone?: string; /** The same name and address in Latin letters, for readers of every language but Ukrainian. */ latin?: Partial<Pick<Seller, "name" | "address">> }

/** Who sells. Until every line is filled in, nothing is for sale: the law and the bank both ask for it. */
export function seller(env: Record<string, string | undefined> = process.env): Seller | null {
  const { SELLER_NAME: name, SELLER_CODE: code, SELLER_ADDRESS: address, SUPPORT_EMAIL: email, SUPPORT_TELEGRAM: telegram, SELLER_PHONE: phone, SELLER_NAME_EN: nameEn, SELLER_ADDRESS_EN: addressEn } = env;
  return name && code && address && email ? { name, code, address, email, ...(telegram && { telegram: telegram.replace(/^@/, "") }), ...(phone && { phone }), ...((nameEn || addressEn) && { latin: { ...(nameEn && { name: nameEn }), ...(addressEn && { address: addressEn }) } }) } : null;
}
/** The seller as the reader can read it. */
export const sellerIn = (locale: string, s = seller()): Seller | null => (s && locale !== "uk" ? { ...s, ...s.latin } : s);
export const mailOn = (env: Record<string, string | undefined> = process.env) => !!(env.SMTP_URL && env.MAIL_FROM);

export async function queueMail(sql: Sql, m: Mail & { userId: string; to: string; kind: MailKind; onceKey?: string; delayMinutes?: number }): Promise<void> {
  await sql`insert into mails (user_id, address, kind, subject, body, once_key, send_after)
    values (${m.userId}, ${m.to}, ${m.kind}, ${m.subject}, ${m.body}, ${m.onceKey ?? null}, now() + make_interval(mins => ${m.delayMinutes ?? 0})) on conflict (once_key) do nothing`;
}

export type SendMail = (m: { to: string; subject: string; text: string }) => Promise<void>;
/** Sends what is due. A failed letter waits longer each time and is given up after five tries. */
export async function sendWaitingMail(sql: Sql, send: SendMail, log: (...a: unknown[]) => void = () => {}): Promise<number> {
  // The CV letter is for people who left. Whoever has already checked the facts does not need it.
  await sql`delete from mails m where m.kind = 'cv_ready' and m.sent_at is null and exists (select 1 from facts f where f.user_id = m.user_id and f.confirmed)`;
  let sent = 0;
  for (const m of await sql`select * from mails where sent_at is null and attempts < 5 and body is not null and send_after <= now() order by id limit 20`) {
    try {
      await send({ to: m.address, subject: m.subject, text: m.body });
      await sql`update mails set sent_at = now(), body = null, error = null where id = ${m.id}`;
      sent++;
    } catch (e) {
      const why = e instanceof Error ? `${e.name}: ${e.message.split("\n")[0]!.slice(0, 160)}` : "unknown error";
      await sql`update mails set attempts = attempts + 1, error = ${why}, send_after = now() + make_interval(mins => (attempts + 1) * (attempts + 1) * 2) where id = ${m.id}`;
      log("mail failed", m.id, m.kind, e instanceof Error ? e.name : "");
    }
  }
  return sent;
}
export const cleanMail = (sql: Sql) => sql`delete from mails where created_at < now() - interval '90 days'`;

// ---- The letters themselves ----

/** Who the letter is for: their words and their calendar. */
export interface Reader { t: T; tz: string }
export const longDate = (v: Reader, d: Date, year = true) => new Intl.DateTimeFormat(v.t.tag, { timeZone: v.tz, day: "numeric", month: "long", ...(year && { year: "numeric" }) }).format(d).replace(/\s*р\.$/, "");
const signature = (t: T, s: Seller | null) => { s = sellerIn(t.locale, s); return s ? t("\n\n—\nAI Recruiter. {name}, company no. {code}, {address}.\nQuestions: {email}{telegram}", { name: s.name, code: s.code, address: s.address, email: s.email, telegram: s.telegram ? `, Telegram @${s.telegram}` : "" }) : t("\n\n—\nAI Recruiter"); };

const compose = (v: Reader, write: (t: T, date: (d: Date) => string, sum: (n: number, currency: string) => string, sign: (s: Seller | null) => string) => Mail): Mail =>
  write(v.t, (d) => longDate(v, d), (n, c) => money(n, c, v.t.tag), (s) => signature(v.t, s));

export const letters = {
  reset: (v: Reader, o: { link: string; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("A new password for AI Recruiter"),
    body: t("Hello!\n\nSomebody, we hope it was you, asked for a new password. To set it, open this link. It works for one day and only once:\n{link}\n\nIf it wasn’t you, do nothing: the password stays the same.{seller}", { link: o.link, seller: sign(o.seller) }),
  })),
  receipt: (v: Reader, o: { app: string; plan: string; amount: number; currency: string; order: string; paidAt: Date; until: Date; next: Date | null; refundDays: number | null; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("We received your payment of {amount}", { amount: sum(o.amount, o.currency) }),
    body: t("Thank you! We received your payment.\n\nPlan: {plan}\nAmount: {amount}\nDate: {paidAt}\nNumber: {order}\n\n{until}{app}\n\nTerms: {app2}/terms\nRefunds: {app2}/refund{seller}", { plan: o.plan, amount: sum(o.amount, o.currency), paidAt: date(o.paidAt), order: o.order, until: o.next ? t("It renews on {next}: we will charge {amount} again then. We’ll remind you three days before. You can turn renewal off with one tap: {app}/app/billing", { next: date(o.next), amount: sum(o.amount, o.currency), app: o.app }) : t("You have access until {until}. Nothing will be charged after that.", { until: date(o.until) }), app: o.refundDays ? t("\n\nNot for you? Within {refundDays} days we return the full amount, the button is where you paid: {app}/app/billing", { refundDays: o.refundDays, app: o.app }) : "", app2: o.app + (t.locale === DEFAULT_LOCALE ? "" : `/${t.locale}`), seller: sign(o.seller) }),
  })),
  renewalSoon: (v: Reader, o: { app: string; amount: number; currency: string; at: Date; card: string | null; letters: number; answers: number; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("Your subscription renews on {at}, {amount}", { at: date(o.at), amount: sum(o.amount, o.currency) }),
    body: t("Hello!\n\nOn {at} we will charge {amount} for the next month{card}.\n\nThis month: {letters} letters, {answers} replies.\n\nIf you don’t need it any more, turn renewal off with one tap: {app}/app/billing{seller}", { at: date(o.at), amount: sum(o.amount, o.currency), card: o.card ? t(" from card {card}", { card: o.card }) : "", letters: o.letters, answers: o.answers, app: o.app, seller: sign(o.seller) }),
  })),
  renewalFailed: (v: Reader, o: { app: string; amount: number; currency: string; until: Date | null; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("The bank declined your subscription payment"),
    body: t("Hello!\n\nThe bank declined a payment of {amount}. Most often there isn’t enough money or the card has expired.{until}\n\nThe payment will be tried again over the next days. To pay with another card: {app}/app/billing{seller}", { amount: sum(o.amount, o.currency), until: o.until ? t(" You have access until {until}.", { until: date(o.until) }) : "", app: o.app, seller: sign(o.seller) }),
  })),
  stopped: (v: Reader, o: { app: string; until: Date | null; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("Renewal is off"),
    body: t("Hello!\n\nRenewal is off, we won’t charge anything more.{until} After that you keep the jobs, the report, your applications and all your texts.\n\nTo turn it on again: {app}/app/billing{seller}", { until: o.until ? t(" You have access until {until}.", { until: date(o.until) }) : "", app: o.app, seller: sign(o.seller) }),
  })),
  endingSoon: (v: Reader, o: { app: string; until: Date; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("Your access ends on {until}", { until: date(o.until) }),
    body: t("Hello!\n\nYour access works until {until}. Nothing will be charged.\n\nStill looking? You can extend it here: {app}/app/billing\nIf you’ve found a job, congratulations! Jobs, applications and texts stay in your account.{seller}", { until: date(o.until), app: o.app, seller: sign(o.seller) }),
  })),
  refund: (v: Reader, o: { amount: number; currency: string; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("We returned {amount}", { amount: sum(o.amount, o.currency) }),
    body: t("Hello!\n\nWe returned {amount} to the card you paid with. Banks take a few days to show it.\n\nJobs, the report, applications and your texts stay in your account for free.{seller}", { amount: sum(o.amount, o.currency), seller: sign(o.seller) }),
  })),
  cvReady: (v: Reader, o: { app: string; facts: number; seller: Seller | null }): Mail => compose(v, (t, date, sum, sign) => ({
    subject: t("We’ve read your CV, check the facts"),
    body: t("Hello!\n\nWe read your CV and wrote out the facts: {facts}. Check that they are all true, and the list opens: jobs where you fit and the light is on.\n\n{app}/app{seller}", { facts: o.facts, app: o.app, seller: sign(o.seller) }),
  })),
};

/** What to say after a payment callback was applied. Returns the letter's kind, for the log. */
export async function mailAfterPayment(sql: Sql, a: { what: string; orderId?: string; userId?: string | null; fresh?: boolean }, app: string, refundDays: number): Promise<MailKind | null> {
  if (!a.fresh || !a.orderId || !a.userId || !mailOn()) return null;
  const [o] = await sql`select o.*, u.email, s.next_charge_at, s.status as sub_status, (select count(*)::int from orders x where x.user_id = o.user_id and x.amount > 0 and x.paid_at is not null) as paid_count
    from orders o join auth.users u on u.id = o.user_id left join subscriptions s on s.id = o.subscription_id where o.id = ${a.orderId}`;
  if (!o) return null;
  const s = seller(), v = await voiceOf(sql, a.userId), base = { userId: a.userId, to: o.email as string };
  if (a.what === "approved" || a.what === "renewed") {
    await queueMail(sql, { ...base, kind: "receipt", onceKey: `receipt:${o.id}`, ...letters.receipt(v, {
      app, plan: o.plan === "months_3" ? v.t("3 months") : v.t("a month"), amount: o.amount, currency: o.currency, order: o.id, paidAt: o.paid_at, until: o.access_until,
      next: o.sub_status === "active" ? o.next_charge_at : null, refundDays: o.paid_count <= 1 ? refundDays : null, seller: s }) });
    return "receipt";
  }
  if (a.what === "renewal_declined") {
    const [u] = await sql`select max(access_until) as until from orders where user_id = ${a.userId} and status = 'approved'`;
    await queueMail(sql, { ...base, kind: "renewal_failed", onceKey: `failed:${o.id}`, ...letters.renewalFailed(v, { app, amount: o.amount, currency: o.currency, until: u?.until ?? null, seller: s }) });
    return "renewal_failed";
  }
  // Paddle agreed to a refund hours after we asked for it: this is when the person hears about it.
  if (a.what === "refunded" && o.provider === "paddle") {
    await queueMail(sql, { ...base, kind: "refund", onceKey: `refund:${o.id}`, ...letters.refund(v, { amount: o.refunded ?? o.amount, currency: o.currency, seller: s }) });
    return "refund";
  }
  return null;
}
