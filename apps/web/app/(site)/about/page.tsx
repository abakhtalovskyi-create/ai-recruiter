import type { Metadata } from "next";
import Link from "next/link";
import { seller } from "@air/db";
import { Missing } from "@/components/notices";
import { Founder, Reach, Requisites, support } from "@/components/offer";

export const metadata: Metadata = { title: "Про нас і контакти" };

export default function About() {
  const s = seller();
  return (
    <main className="plain wrap"><article>
      <h1>Про нас</h1>
      <p className="lead">AI-рекрутер це програма для людей, які шукають роботу за комп’ютером. Вона показує, де справді відповідають, і допомагає скласти відгук без вигаданого досвіду.</p>
      <Founder />
      <h2>На чому заробляємо</h2><p>Лише на підписці тих, хто шукає роботу. Роботодавці нам не платять, і місце у списку купити не можна.</p>
      <h2>Чого не робимо</h2>
      <ul><li>Не влаштовуємо на роботу і не беремо за це грошей.</li><li>Не подаємося замість тебе: кожен відгук надсилаєш ти.</li><li>Не вигадуємо досвід, якого немає в резюме.</li><li>Не продаємо й не показуємо резюме роботодавцям.</li></ul>
      <h2>Сервіс новий</h2><p>Відгуків клієнтів ще немає, і вигаданих ми не покажемо. Натомість можна перевірити будь-яку вакансію без реєстрації і прочитати, <Link href="/how">як ми рахуємо</Link>.</p>
      {(s || support().any) && <><h2>Контакти</h2>{support().any && <p><Reach /></p>}{s && <p><Requisites s={s} /></p>}</>}
    </article><aside className="keeper"><Missing start="/register" /></aside></main>
  );
}
