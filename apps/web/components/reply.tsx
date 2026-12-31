import { REPLY_TEXT, type ReplyLevel } from "@air/core";

/** Three windows of one house: the more of them are lit, the readier they answer. Blinds mean we do not know. */
export function ReplyMark({ level, label = true }: { level: ReplyLevel; label?: boolean }) {
  return (
    <span className={`reply l${level}`} title={REPLY_TEXT[level]} role={label ? "img" : undefined} aria-label={label ? REPLY_TEXT[level] : undefined} aria-hidden={label ? undefined : true}>
      <i /><i /><i />
    </span>
  );
}

/** The product's sign: a lit window, and Офер already in it. */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#ffd268" />
      <path d="M7.500 32q-1.500-9 2.300-12.500L9 9.500l5.500 4h4l5.500-4l-.8 10q3.800 3.500 2.300 12.500z" fill="#16224a" /><circle cx="13.500" cy="19" r="1.800" fill="#ffd268" /><circle cx="19.500" cy="19" r="1.800" fill="#ffd268" />
    </svg>
  );
}
