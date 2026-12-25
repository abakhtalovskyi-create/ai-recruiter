import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI-рекрутер",
  description: "Покаже, куди варто подаватися, щоб тобі відповіли",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <body>
        <header className="top">
          <Link href="/" className="brand">AI-рекрутер</Link>
          <nav><Link href="/app">Мій кабінет</Link></nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
