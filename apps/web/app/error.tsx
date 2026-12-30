"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="narrow"><h1>Сторінка не відкрилася</h1><p className="muted">Помилка на нашому боці, твої дані на місці.</p><p><button className="btn" onClick={reset}>Спробувати ще раз</button></p></div>;
}
