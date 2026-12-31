import Link from "next/link";
import { Cat } from "./scene";

/** One sheet on the board: the question is always readable, the answer unfolds. */
export const Notice = ({ q, children }: { q: string; children: React.ReactNode }) => <details className="pin"><summary>{q}</summary>{children}</details>;

/** The one everybody is looking for. */
export function Missing({ start }: { start: string }) {
  return (
    <div className="pin missing">
      <h3>Загубився Офер</h3>
      <div className="photo"><Cat pose="front" size={104} /></div>
      <p>Рудий, з характером. Обходить темні двері, а де світиться, може й зайти. Востаннє бачили на співбесіді.</p>
      <p>Хто шукає, відривайте:</p>
      <div className="strips">{["Шукаю", "Шукаю", "Шукаю", "Шукаю", "Шукаю"].map((t, i) => i === 3 ? <i key={i} aria-hidden="true" /> : i === 1 ? <Link key={i} href={start}>{t}</Link> : <span key={i} aria-hidden="true">{t}</span>)}</div>
    </div>
  );
}

/** The caretaker of the quiet pages: a note in the margin, and a cat on it. */
export const Keeper = ({ children }: { children: React.ReactNode }) => <aside className="keeper"><p>{children}</p><Cat pose="sleep" size={104} /></aside>;
