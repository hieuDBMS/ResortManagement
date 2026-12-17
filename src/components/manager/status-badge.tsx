import type { Tone } from "@/lib/domain";
import { cn } from "@/lib/utils";

const TONE_DOT: Record<Tone, string> = {
  good: "bg-status-good",
  info: "bg-status-info",
  warning: "bg-status-warning",
  serious: "bg-status-serious",
  critical: "bg-status-critical",
  neutral: "bg-status-neutral",
};

/** A status shown as a coloured dot plus its label, so it never relies on colour alone. */
export function StatusBadge({
  label,
  tone,
  className,
}: {
  label: string;
  tone: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", TONE_DOT[tone])} />
      {label}
    </span>
  );
}

export function toneDotClass(tone: Tone): string {
  return TONE_DOT[tone];
}
