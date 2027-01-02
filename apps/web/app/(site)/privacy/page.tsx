import { sellerIn } from "@air/db";
import { Reach, Requisites, support } from "@/components/offer";
import { EDITION } from "@/lib/ui";
import { Keeper } from "@/components/notices";
import { msg } from "@air/core/src/i18n/t";
import { rich } from "@/lib/rich";
import { getT, pageMeta } from "@/lib/i18n";

export const generateMetadata = () => pageMeta(msg("Your data"), "/privacy");

export default async function Privacy() {
  const t = await getT();
  const s = sellerIn(t.locale);
  return (
    <main className="plain wrap"><article>
      <h1>{t("What we do with your data")}</h1>
      {s && <p>{rich(t, "{requisites} is responsible for the data.{Reach}", { requisites: <Requisites s={s} />, Reach: support().any && <>{rich(t, "Questions about data: {reach}.", { reach: <Reach /> })}</> })}</p>}
      <h2>{t("Who sees my CV")}</h2>
      <ul><li>{rich(t, "<b>You</b> see everything and confirm every fact.", { b: (c) => <b>{c}</b> })}</li><li>{rich(t, "<b>The AI model Claude</b> by the American company Anthropic gets the text of your CV to write out your experience. For a letter it gets the confirmed facts and the job description, without your email. For advice on your search it gets the confirmed facts, your answers, your notes on the weekly steps and the number of applications and replies.", { b: (c) => <b>{c}</b> })}</li><li>{rich(t, "<b>The service administrator</b> opens a CV only when automatic reading fails. Every opening is logged.", { b: (c) => <b>{c}</b> })}</li><li>{rich(t, "<b>Employers</b> get nothing from us. We don’t sell data.", { b: (c) => <b>{c}</b> })}</li></ul>
      <p>{t("You can remove your phone, address, photo and date of birth from the file: matching doesn’t need them.")}</p>
      <h2>{t("What we keep")}</h2><p>{t("Your email, a password in a form it can’t be restored from, your CV and its text, facts, search conditions, answers about your search, the plan, notes on its steps and the advice, language, country and time zone, decisions about jobs, letter texts, applications with notes, payments and the letters we sent you. If you connect Telegram, the number of the chat with the bot too.")}</p>
      <h2>{t("People you know")}</h2><p>{t("In “My people” you may write down who works where. A first name is enough. Only you see it: we don’t write to these people, don’t show them to anybody and don’t give them to the AI model. You can remove a person with one press.")}</p>
      <h2>{t("What we count for everybody")}</h2><p>{t("From all accounts together we count how many people found a job and how often a company answers. These are only totals, and never of fewer than five people.")}</p>
      <h2>{t("Why")}</h2><p>{t("To match jobs, count the report, write texts and send the letters you need. There’s no advertising in the letters.")}</p>
      <h2>{t("Where and for how long")}</h2><p>{t("The data is on our server in the EU for as long as you have an account. After deletion it’s gone at once, and from backups within 7 days. Payment records are kept as long as tax law requires, without your CV, letters and email. Addresses from which someone tried to log in are kept for a day to protect passwords from guessing, and sent letters for 90 days without their text.")}</p>
      <p>{rich(t, "Anthropic usually keeps requests for up to 30 days, longer in the cases described in <a>its policy</a>. Payments are handled by WayForPay in hryvnias and by Paddle in dollars, we don’t see your card.", { a: (c) => <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-api-data" target="_blank" rel="noopener noreferrer">{c}</a> })}</p>
      <h2>{t("Your rights")}</h2><p>{t("In the settings you can download everything in one file and delete your account with all data. If you think we break your rights, you can complain to the data protection authority of your country.")}</p>
      <p className="muted small">{t("Version of {EDITION}.", { EDITION })}</p>
    </article><Keeper>{t("Your CV doesn’t go round the neighbours.")}</Keeper></main>
  );
}
