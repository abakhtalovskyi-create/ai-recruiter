import { Flash } from "@/components/toast";
import { msg } from "@air/core/src/i18n/t";
import { getT } from "@/lib/i18n";

const DONE = { retry: msg("The CV is in the queue again"), applied: msg("The profile is created, the person will see the facts to check") };

export default async function Cvs({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const t = await getT();
  const { done } = await searchParams;
  return <><Flash text={!!done && t(DONE[done as keyof typeof DONE])} /><div className="blank" style={{ marginTop: 24 }}><h2>{t("Choose a CV")}</h2><p>{t("Every opening is written to the log, so we show nothing in advance.")}</p></div></>;
}
