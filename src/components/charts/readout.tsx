import type { ReactNode } from "react";

export type ReadoutItem = { name: string; value: string; mark: ReactNode };

/**
 * The figures of the point under the finger, above the chart. On a phone a
 * floating tooltip would sit under the hand or run off the screen; this line
 * never moves. Wider screens show the tooltip instead.
 */
export function Readout({
  label,
  note,
  items,
}: {
  label: string;
  /** Right of the label: the difference, or a hint while nothing is picked. */
  note?: string;
  items: ReadoutItem[];
}) {
  return (
    <div aria-live="polite" className="space-y-1 sm:hidden print:hidden">
      <p className="flex items-baseline justify-between gap-3 text-xs whitespace-nowrap">
        <span className="font-semibold">{label}</span>
        <span className="truncate text-right text-muted-foreground tabular-nums">
          {note}
        </span>
      </p>
      {/* The same height for every amount: the chart must not move under the
          finger that slides over it. */}
      <ul className="grid grid-cols-2 gap-x-3 text-xs">
        {items.map((item) => (
          <li key={item.name} className="min-w-0">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {item.mark}
              <span className="truncate">{item.name}</span>
            </span>
            <span className="block truncate text-sm font-medium tabular-nums">
              {item.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
