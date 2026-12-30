import Link from "next/link";
import { Logo } from "@/components/reply";
import { currentUser } from "@/lib/auth";
import "../site.css";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser(), contact = process.env.SUPPORT_CONTACT;
  return (
    <div className="site">
      <header className="top">
        <div className="wrap">
          <Link href="/" className="brand"><Logo />AI-рекрутер</Link>
          <nav aria-label="Головне меню">
            {user ? <Link className="btn sm" href="/app">Мій кабінет</Link> : <><Link href="/login">Увійти</Link><Link className="btn sm" href="/register">Почати</Link></>}
          </nav>
        </div>
      </header>
      {children}
      <footer className="foot">
        <div className="wrap small">
          <span>Працюємо для кандидата, а не для роботодавця.</span>
          <span className="row"><Link href="/privacy">Як ми обробляємо дані</Link>{contact && <span>Підтримка: {contact}</span>}</span>
        </div>
      </footer>
    </div>
  );
}
