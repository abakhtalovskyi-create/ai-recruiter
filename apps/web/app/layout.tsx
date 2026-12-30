import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI-рекрутер: подавайся туди, де відповідають", template: "%s · AI-рекрутер" },
  description: "Показує, які вакансії тобі підходять і де рекрутер справді відповідає. Текст відгуку лише з твоїх фактів.",
};
export const viewport: Viewport = { themeColor: "#ffc53d" };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <head>
        <link rel="preload" href="/fonts/fixel-display-cyrillic-800-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/fixel-text-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
