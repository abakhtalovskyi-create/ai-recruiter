import type { Metadata, Viewport } from "next";
import type { Locale } from "@air/core";
import { Spoken } from "@/components/spoken";
import { Clock } from "@/components/ways";
import { getT } from "@/lib/i18n";
import "./fonts.css";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
    title: { default: t("AI Recruiter: knock where the light is on"), template: t("%s · AI Recruiter") },
    description: t("A street where every window is a job and the light is on where it’s worth knocking. See which jobs fit you and where anyone is home. Letters made only from your own facts."),
    openGraph: { siteName: t("AI Recruiter"), locale: t.tag.replace("-", "_"), images: [{ url: `/og-${t.locale}.png`, width: 1200, height: 630 }] }, twitter: { card: "summary_large_image", images: [`/og-${t.locale}.png`] },
  };
}
export const viewport: Viewport = { themeColor: "#0d1530" };
export const dynamic = "force-dynamic";

/** The two files the first screen needs, in the alphabet of the page. */
const FONTS = ["dela-gothic-one", "fixel-text"], ALPHABET: Partial<Record<Locale, string>> = { uk: "cyrillic" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <html lang={t.locale}>
      <head>{FONTS.map((f) => <link key={f} rel="preload" href={`/fonts/${f}-${ALPHABET[t.locale] ?? "latin"}-400-normal.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />)}</head>
      <body><Spoken>{children}</Spoken><Clock /></body>
    </html>
  );
}
