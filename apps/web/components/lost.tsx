import { Cat } from "./scene";

/** A dark window, and somebody's eyes in it. */
export function Lost({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="lost">
      <div className="pane" aria-hidden="true"><Cat pose="peek" size={150} /></div>
      <div><h1>{title}</h1><p>{text}</p>{children}</div>
    </div>
  );
}
