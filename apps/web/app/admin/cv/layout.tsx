import type { Metadata } from "next";
import { listCvs, statusKeys } from "@air/db";
import { CvFrame } from "@/components/cv-queue";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CV_STATUS, ago } from "@/lib/ui";
import { retryAll } from "../actions";
import { getT } from "@/lib/i18n";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT())("CVs") });

export default async function CvLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  await requireAdmin();
  const [cvs, keys] = await Promise.all([listCvs(sql, { all: true }), statusKeys(sql)]);
  return <CvFrame retryAll={retryAll} manual={(keys.get("worker")?.value.llm ?? "none") === "none"} rows={cvs.map((c) => ({ id: c.id, file: c.fileName, email: c.email, status: c.status, text: t(CV_STATUS[c.status] ?? c.status), at: ago(t, c.createdAt), error: c.error }))}>{children}</CvFrame>;
}
