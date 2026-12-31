import nodemailer from "nodemailer";
import type { SendMail } from "@air/db";

/** Any mail service that speaks SMTP: SMTP_URL=smtps://user:password@host:465, MAIL_FROM="AI-рекрутер <hello@domain>". */
export function smtp(url = process.env.SMTP_URL!, from = process.env.MAIL_FROM!): SendMail {
  const t = nodemailer.createTransport(url, { from });
  return async ({ to, subject, text }) => { await t.sendMail({ to, subject, text, headers: { "auto-submitted": "auto-generated" } }); };
}
