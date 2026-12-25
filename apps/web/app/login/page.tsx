import { signIn } from "../actions";
import { supabaseEnabled } from "@/lib/auth";

const ERR: Record<string, string> = { email: "Перевір адресу пошти.", send: "Не вдалося надіслати лист. Спробуй ще раз за хвилину." };

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams;
  const magic = supabaseEnabled();
  return (
    <>
      <h1>Вхід</h1>
      {sent && <p className="notice ok">Ми надіслали посилання для входу. Відкрий пошту і перейди за ним.</p>}
      {error && <p className="notice error">{ERR[error] ?? "Щось пішло не так."}</p>}
      <form action={signIn} className="card">
        <label htmlFor="email">Пошта</label>
        <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
        <p className="muted">{magic ? "Пароль не потрібен: надішлемо посилання для входу." : "Локальний режим розробки: вхід без листа."}</p>
        <button className="btn" type="submit">{magic ? "Надіслати посилання" : "Увійти"}</button>
      </form>
    </>
  );
}
