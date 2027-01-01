import { getT } from "@/lib/i18n";
export default async function Loading() {
  const t = await getT();
  return <div className="page" role="status" aria-label={t("Loading")}><div className="sk" style={{ height: 44, width: "min(420px,80%)" }} /><div className="sk" style={{ height: 300, borderRadius: 22, marginTop: 24 }} /><div className="sk" style={{ height: 90, marginTop: 24 }} /></div>;
}
