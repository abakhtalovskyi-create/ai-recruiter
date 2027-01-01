import { getT } from "@/lib/i18n";
import { SpeakIn } from "./speak";

/** Gives everything inside it the words of the reader's language, in the browser too. */
export async function Spoken({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return <SpeakIn locale={t.locale} tz={t.tz} country={t.tag === "en-US" ? "US" : null}>{children}</SpeakIn>;
}
