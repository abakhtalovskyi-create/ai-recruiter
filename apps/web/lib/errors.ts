import { msg } from "@air/core/src/i18n/t";
import type { W } from "@/lib/t";
/** Every code that can come back in ?error=. Unknown codes get a neutral line, never the raw text. */
const ERR: Record<string, string> = {
  email: msg("Check the email address."),
  wrong_password: msg("Wrong email or password."),
  weak_password: msg("The password must be 8 to 200 characters long."),
  too_many: msg("Too many tries. Try again in 15 minutes."),
  too_many_new: msg("Too many tries from your network. Try again in an hour."),
  no_mail: msg("We can’t send letters yet. Write to support from this address."),
  taken: msg("There is already an account with this email."),
  blocked: msg("Access to this account is closed. Write to support."),
  expired: msg("The link has been used or is out of date. Ask for a new one."),
  nofile: msg("Choose your CV file."),
  big: msg("The file is too big, 8 MB at most."),
  consent: msg("We need your consent to process the CV."),
  limit: msg("That’s the limit for today. Try tomorrow."),
  format: msg("We read CVs in PDF, DOCX or TXT."),
  scan: msg("There is no text in the file, it looks like a picture or a scan. Save your CV as PDF from Word or Google Docs, or just paste the text."),
  short: msg("There is too little text. Paste the whole CV, at least a few sentences about your experience."),
  damaged: msg("The file doesn’t open. Try saving it again or in another format."),
  roles: msg("Name at least one job title."),
  workplace: msg("Choose at least one way of working."),
  facts: msg("Mark at least one fact that is true."),
  confirm: msg("To delete your data, type the word DELETE."),
  json: msg("This doesn’t look like a parsed CV in the right format."),
};
export const errorText = (t: W, code: string) => ERR[code] ? t(ERR[code]) : t("Something went wrong. Try again.");
