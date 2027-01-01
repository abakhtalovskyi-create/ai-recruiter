import Link from "next/link";
import { Cat } from "./scene";
import { getT } from "@/lib/i18n";

/** One sheet on the board: the question is always readable, the answer unfolds. */
export const Notice = ({ q, children }: { q: string; children: React.ReactNode }) => <details className="pin"><summary>{q}</summary>{children}</details>;

/** The one everybody is looking for. */
export async function Missing({ start }: { start: string }) {
  const t = await getT();
  return (
    <div className="pin missing">
      <h3>{t("Lost: Offer")}</h3>
      <div className="photo"><Cat pose="front" size={104} /></div>
      <p>{t("Ginger, strong opinions. Keeps away from dark doors, but may walk in where the light is on. Last seen at an interview.")}</p>
      <p>{t("If you’re looking too, tear one off:")}</p>
      <div className="strips">{[t("Looking"), t("Looking"), t("Looking"), t("Looking"), t("Looking")].map((t, i) => i === 3 ? <i key={i} aria-hidden="true" /> : i === 1 ? <Link key={i} href={start}>{t}</Link> : <span key={i} aria-hidden="true">{t}</span>)}</div>
    </div>
  );
}

/** The caretaker of the quiet pages: a note in the margin, and a cat on it. */
export const Keeper = ({ children }: { children: React.ReactNode }) => <aside className="keeper"><p>{children}</p><Cat pose="sleep" size={104} /></aside>;
