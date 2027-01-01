import { Flash } from "@/components/toast";
import { getT } from "@/lib/i18n";

export default async function Users({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const t = await getT();
  return <><Flash text={(await searchParams).done === "deleted" && t("The person and all their data are deleted")} /><div className="blank" style={{ marginTop: 24 }}><h2>{t("Choose a person")}</h2><p>{t("Here you’ll see what they’re looking for, where they stopped and how you can help.")}</p></div></>;
}
