/** An empty field with one dot out of place. */
export function Lost({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div style={{ padding: "clamp(28px,8vw,96px) clamp(18px,5vw,64px)", maxWidth: 760 }}>
      <svg viewBox="0 0 264 72" width="264" height="72" aria-hidden="true">{Array.from({ length: 33 }, (_, i) => i !== 16 && <circle key={i} cx={(i % 11) * 24 + 12} cy={Math.floor(i / 11) * 24 + 12} r="8" fill="var(--side)" />)}<circle cx="150" cy="58" r="8" fill="var(--sun)" stroke="var(--ink)" strokeWidth="2" /></svg>
      <h1 style={{ fontSize: "clamp(32px,5vw,52px)", margin: "24px 0 10px" }}>{title}</h1><p style={{ fontSize: 18 }}>{text}</p>{children}
    </div>
  );
}
