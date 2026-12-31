"use client";
import { Lost } from "@/components/lost";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Lost title="Сторінка не відкрилася" text="Помилка на нашому боці, твої дані на місці."><p className="row"><button className="btn" onClick={reset}>Спробувати ще раз</button><a className="btn ghost" href="/">На головну</a></p>{error.digest && <p className="muted small" style={{ marginTop: 20 }}>Якщо повторюється, напиши нам цей код: {error.digest}</p>}</Lost>;
}
