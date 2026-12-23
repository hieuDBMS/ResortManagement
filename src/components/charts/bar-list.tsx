import { formatPercent, formatVND } from "@/lib/format";

export type BarDatum = { label: string; value: number };

/**
 * Ranked horizontal bars for one series of money values, as in the finance report:
 * name, exact amount and share stand beside each bar, so nothing hides in a tooltip.
 */
export function BarList({
  data,
  title,
  color = "var(--chart-1)",
  empty = "Chưa có số liệu trong kỳ này.",
}: {
  data: BarDatum[];
  title: string;
  /** Blue for what comes in, orange (`--chart-2`) for what goes out. */
  color?: string;
  empty?: string;
}) {
  const max = Math.max(0, ...data.map((d) => d.value));
  const total = data.reduce((sum, d) => sum + d.value, 0);

  if (max === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
    );
  }

  return (
    <ul aria-label={title} className="space-y-3">
      {data.map(({ label, value }) => (
        <li key={label} className="text-sm">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate" title={label}>
              {label}
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {formatVND(value)}
            </span>
          </span>
          <span className="mt-1.5 flex items-center gap-3">
            <span
              aria-hidden
              className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <span
                className="block h-full rounded-full"
                style={{ width: `${(value / max) * 100}%`, background: color }}
              />
            </span>
            <span className="w-11 text-right text-xs text-muted-foreground tabular-nums">
              {formatPercent(value / total)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
