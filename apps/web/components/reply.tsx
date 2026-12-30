import { REPLY_TEXT, type ReplyLevel } from "@air/core";

/** Three dots: how readily they answer. Hollow dots mean we do not know, which is not the same as "rarely". */
export function ReplyMark({ level, label = true }: { level: ReplyLevel; label?: boolean }) {
  return (
    <span className={`reply l${level}`} title={REPLY_TEXT[level]} role={label ? "img" : undefined} aria-label={label ? REPLY_TEXT[level] : undefined} aria-hidden={label ? undefined : true}>
      <i /><i /><i />
    </span>
  );
}

/** The product's sign: a field where one answers. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
      {[3, 11, 19].flatMap((y) => [3, 11, 19].map((x) => (x === 19 && y === 3 ? null : <circle key={`${x}${y}`} cx={x} cy={y} r="2.3" fill="currentColor" opacity=".34" />)))}
      <circle cx="17.5" cy="4.5" r="4.5" fill="var(--go)" />
    </svg>
  );
}
