import { signIn } from "../actions";

const ERR: Record<string, string> = {
  email: "Перевір адресу пошти.",
  wrong_password: "Невірний пароль для цієї пошти.",
  weak_password: "Пароль має бути не коротший за 8 символів.",
  too_many: "Забагато спроб. Спробуй через 15 хвилин.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1>Вхід</h1>
      {error && <p className="notice error">{ERR[error] ?? "Щось пішло не так."}</p>}
      <form action={signIn} className="card">
        <label htmlFor="email">Пошта</label>
        <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
        <label htmlFor="password">Пароль</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="current-password" />
        <p className="muted">Якщо акаунта з такою поштою ще немає, ми створимо його з цим паролем.</p>
        <button className="btn" type="submit">Увійти</button>
      </form>
    </>
  );
}
