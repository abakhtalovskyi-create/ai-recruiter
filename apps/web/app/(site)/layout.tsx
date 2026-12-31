import Link from "next/link";
import { Contact } from "@/components/offer";
import { Logo } from "@/components/reply";
import { currentUser } from "@/lib/auth";
import "../site.css";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <div className="site">
      <header className="top">
        <div className="wrap">
          <Link href="/" className="brand"><Logo />AI-рекрутер</Link>
          <nav aria-label="Головне меню">
            <Link className="wide" href="/how">Як рахуємо</Link><Link className="wide" href="/#price">Ціна</Link>
            {user ? <Link className="btn sm" href="/app">Мій кабінет</Link> : <><Link href="/login">Увійти</Link><Link className="btn sm wide" href="/register">Почати</Link></>}
          </nav>
        </div>
      </header>
      {children}
      <footer className="foot"><div className="wrap"><Contact /></div></footer>
    </div>
  );
}
