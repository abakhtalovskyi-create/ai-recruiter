import type { Sql } from "./client.js";

/**
 * Letters are written to a table first and sent by the worker, so a page never waits for
 * the mail server and nothing is lost when it is down. Plain text: short, readable
 * everywhere, and nothing to track people with.
 */
export type MailKind = "reset" | "receipt" | "renewal_soon" | "renewal_failed" | "stopped" | "ending_soon" | "refund" | "cv_ready";
export interface Mail { subject: string; body: string }
export interface Seller { name: string; code: string; address: string; email: string; telegram?: string; phone?: string }

/** Who sells. Until every line is filled in, nothing is for sale: the law and the bank both ask for it. */
export function seller(env: Record<string, string | undefined> = process.env): Seller | null {
  const { SELLER_NAME: name, SELLER_CODE: code, SELLER_ADDRESS: address, SUPPORT_EMAIL: email, SUPPORT_TELEGRAM: telegram, SELLER_PHONE: phone } = env;
  return name && code && address && email ? { name, code, address, email, ...(telegram && { telegram: telegram.replace(/^@/, "") }), ...(phone && { phone }) } : null;
}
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

const date = (d: Date) => new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "long", year: "numeric" }).format(d).replace(/\s*р\.$/, "");
const sign = (s: Seller | null) => (s ? `\n\n—\nAI-рекрутер. ${s.name}, код ${s.code}, ${s.address}.\nПитання: ${s.email}${s.telegram ? `, Telegram @${s.telegram}` : ""}` : "\n\n—\nAI-рекрутер");

export const letters = {
  reset: (o: { link: string; seller: Seller | null }): Mail => ({
    subject: "Новий пароль для AI-рекрутера",
    body: `Добрий день!\n\nХтось, сподіваємося ти, попросив новий пароль. Щоб його задати, відкрий посилання, воно працює добу й один раз:\n${o.link}\n\nЯкщо це не ти, нічого не роби: пароль лишиться той самий.${sign(o.seller)}`,
  }),
  receipt: (o: { app: string; plan: string; amount: number; order: string; paidAt: Date; until: Date; next: Date | null; refundDays: number | null; seller: Seller | null }): Mail => ({
    subject: `Оплату ${o.amount} ₴ отримано`,
    body: `Дякуємо! Оплату отримано.\n\nТариф: ${o.plan}\nСума: ${o.amount} ₴\nДата: ${date(o.paidAt)}\nНомер: ${o.order}\n\n${o.next ? `Доступ продовжиться ${date(o.next)}: тоді спишемо ще ${o.amount} ₴. За три дні нагадаємо. Вимкнути продовження можна одним дотиком: ${o.app}/app/billing` : `Доступ працює до ${date(o.until)}. Далі нічого не спишеться.`}${o.refundDays ? `\n\nНе підійшло? Протягом ${o.refundDays} днів повернемо всю суму, кнопка там само, де оплата: ${o.app}/app/billing` : ""}\n\nУмови: ${o.app}/terms\nПовернення грошей: ${o.app}/refund${sign(o.seller)}`,
  }),
  renewalSoon: (o: { app: string; amount: number; at: Date; card: string | null; letters: number; answers: number; seller: Seller | null }): Mail => ({
    subject: `${date(o.at)} продовжимо підписку, ${o.amount} ₴`,
    body: `Добрий день!\n\n${date(o.at)} спишемо ${o.amount} ₴ за наступний місяць${o.card ? ` з картки ${o.card}` : ""}.\n\nЗа цей місяць: відгуків ${o.letters}, відповідей ${o.answers}.\n\nЯкщо більше не потрібно, вимкни продовження одним дотиком: ${o.app}/app/billing${sign(o.seller)}`,
  }),
  renewalFailed: (o: { app: string; amount: number; until: Date | null; seller: Seller | null }): Mail => ({
    subject: "Банк відхилив оплату підписки",
    body: `Добрий день!\n\nБанк відхилив списання ${o.amount} ₴. Найчастіше це брак коштів або закінчений строк картки.${o.until ? ` Доступ працює до ${date(o.until)}.` : ""}\n\nWayForPay спробує ще раз наступного дня. Щоб заплатити іншою карткою: ${o.app}/app/billing${sign(o.seller)}`,
  }),
  stopped: (o: { app: string; until: Date | null; seller: Seller | null }): Mail => ({
    subject: "Продовження вимкнено",
    body: `Добрий день!\n\nПродовження вимкнено, більше нічого не спишемо.${o.until ? ` Доступ працює до ${date(o.until)}.` : ""} Далі лишаться вакансії, звіт, заявки й усі твої тексти.\n\nУвімкнути знову: ${o.app}/app/billing${sign(o.seller)}`,
  }),
  endingSoon: (o: { app: string; until: Date; seller: Seller | null }): Mail => ({
    subject: `Доступ закінчиться ${date(o.until)}`,
    body: `Добрий день!\n\nТвій доступ працює до ${date(o.until)}. Нічого не спишеться.\n\nЯкщо ще шукаєш, продовжити можна тут: ${o.app}/app/billing\nЯкщо роботу знайдено, вітаємо! Вакансії, заявки й тексти лишаються в кабінеті.${sign(o.seller)}`,
  }),
  refund: (o: { amount: number; seller: Seller | null }): Mail => ({
    subject: `Повернули ${o.amount} ₴`,
    body: `Добрий день!\n\nМи повернули ${o.amount} ₴ на картку, з якої була оплата. Банк зараховує їх за кілька днів.\n\nВакансії, звіт, заявки й твої тексти лишаються в кабінеті безкоштовно.${sign(o.seller)}`,
  }),
  cvReady: (o: { app: string; facts: number; seller: Seller | null }): Mail => ({
    subject: "Резюме прочитано, перевір факти",
    body: `Добрий день!\n\nМи прочитали твоє резюме і виписали з нього факти: ${o.facts}. Перевір, що все правда, і відкриється список вакансій, де ти підходиш і де відповідають.\n\n${o.app}/app${sign(o.seller)}`,
  }),
};

/** What to say after a payment callback was applied. Returns the letter's kind, for the log. */
export async function mailAfterPayment(sql: Sql, a: { what: string; orderId?: string; userId?: string | null; fresh?: boolean }, app: string, refundDays: number): Promise<MailKind | null> {
  if (!a.fresh || !a.orderId || !a.userId || !mailOn()) return null;
  const [o] = await sql`select o.*, u.email, s.next_charge_at, s.status as sub_status, (select count(*)::int from orders x where x.user_id = o.user_id and x.amount_uah > 0 and x.paid_at is not null) as paid_count
    from orders o join auth.users u on u.id = o.user_id left join subscriptions s on s.id = o.subscription_id where o.id = ${a.orderId}`;
  if (!o) return null;
  const s = seller(), base = { userId: a.userId, to: o.email as string };
  if (a.what === "approved" || a.what === "renewed") {
    await queueMail(sql, { ...base, kind: "receipt", onceKey: `receipt:${o.id}`, ...letters.receipt({
      app, plan: o.plan === "months_3" ? "3 місяці" : "місяць", amount: o.amount_uah, order: o.id, paidAt: o.paid_at, until: o.access_until,
      next: o.sub_status === "active" ? o.next_charge_at : null, refundDays: o.paid_count <= 1 ? refundDays : null, seller: s }) });
    return "receipt";
  }
  if (a.what === "renewal_declined") {
    const [u] = await sql`select max(access_until) as until from orders where user_id = ${a.userId} and status = 'approved'`;
    await queueMail(sql, { ...base, kind: "renewal_failed", onceKey: `failed:${o.id}`, ...letters.renewalFailed({ app, amount: o.amount_uah, until: u?.until ?? null, seller: s }) });
    return "renewal_failed";
  }
  return null;
}
