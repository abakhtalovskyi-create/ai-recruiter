import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: "AI-рекрутер: стукай туди, де світиться", template: "%s · AI-рекрутер" },
  description: "Вулиця, де кожне вікно це вакансія, а світло горить там, де рекрутер відповідає. Показує, які вакансії тобі підходять і де рекрутер справді відповідає. Текст відгуку лише з твоїх фактів.",
};
export const viewport: Viewport = { themeColor: "#0d1530" };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <head>
        <link rel="preload" href="/fonts/dela-gothic-one-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/fixel-text-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
