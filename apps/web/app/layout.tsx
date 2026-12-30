import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI-рекрутер", template: "%s · AI-рекрутер" },
  description: "Показує, куди варто подаватися, щоб тобі відповіли",
};
export const viewport: Viewport = { themeColor: "#ffffff" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const contact = process.env.SUPPORT_CONTACT;
  return (
    <html lang="uk">
      <body>
        <header className="top">
          <div>
            <Link href="/" className="brand">AI-рекрутер</Link>
            <nav className="top-links" aria-label="Головне меню">
              {user?.isAdmin && <Link href="/admin">Адмінка</Link>}
              {user ? <Link href="/app">Мій кабінет</Link> : <><Link href="/login">Увійти</Link><Link className="btn sm" href="/register">Почати</Link></>}
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer>
          <div>
            <span>AI-рекрутер працює для кандидата, а не для роботодавця.</span>
            <span className="row"><Link href="/privacy">Приватність</Link>{contact && <span>Підтримка: {contact}</span>}</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
