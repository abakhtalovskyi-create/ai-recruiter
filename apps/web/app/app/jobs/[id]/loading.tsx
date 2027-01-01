import { getT } from "@/lib/i18n";

export default async function Loading() {
  const t = await getT();
  return <div role="status" aria-label={t("Opening the job")} style={{ paddingTop: 72 }}><div className="sk" style={{ height: 40, width: "70%" }} /><div className="sk" style={{ height: 20, width: "40%", margin: "14px 0 22px" }} /><div className="sk" style={{ height: 150, borderRadius: 18 }} /><div className="sk" style={{ height: 260, marginTop: 40 }} /></div>;
}
