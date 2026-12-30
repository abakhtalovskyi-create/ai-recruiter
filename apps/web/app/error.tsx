"use client";
import { Lost } from "@/components/lost";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <Lost title="Сторінка не відкрилася" text="Помилка на нашому боці, твої дані на місці."><button className="btn" onClick={reset}>Спробувати ще раз</button></Lost>;
}
