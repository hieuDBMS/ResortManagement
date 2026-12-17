"use client";

import { useState } from "react";

import { formatCompactVND, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BarDatum = { label: string; value: number };

/**
 * Ranked horizontal bars for one series of money values, with the value at
 * the tip of each bar. Hover or focus a row to see the exact amount and share.
 */
export function BarList({
  data,
  title,
  empty = "Chưa có số liệu trong kỳ này.",
}: {
  data: BarDatum[];
  title: string;
  empty?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...data.map((d) => d.value));
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const share = (value: number) => formatPercent(total > 0 ? value / total : 0);

  if (max === 0) {
    return (
      <figure aria-label={title}>
        <p className="py-6 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      </figure>
    );
  }

  return (
    <figure aria-label={title} className="space-y-1">
      {data.map((datum, index) => (
        <div
          key={datum.label}
          tabIndex={0}
          role="img"
          aria-label={`${datum.label}: ${formatVND(datum.value)}, ${share(datum.value)}`}
          onMouseEnter={() => setActive(index)}
          onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(index)}
          onBlur={() => setActive(null)}
          className={cn(
            "relative grid grid-cols-[7.5rem_1fr] items-center gap-3 rounded-sm px-1 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring",
            active === index && "bg-muted/60",
          )}
        >
          <span className="truncate text-sm">{datum.label}</span>
          <span className="flex items-center gap-2">
            <span
              className="h-5 rounded-r bg-chart-1"
              style={{ width: `calc((100% - 4.5rem) * ${datum.value / max})` }}
            />
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatCompactVND(datum.value)}
            </span>
          </span>
          {active === index ? (
            <span className="pointer-events-none absolute top-full right-0 z-10 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md">
              <span className="font-semibold">{datum.label}</span>
              <span className="ml-3 tabular-nums">
                {formatVND(datum.value)}
              </span>
              <span className="ml-2 text-muted-foreground">
                ({share(datum.value)} tổng)
              </span>
            </span>
          ) : null}
        </div>
      ))}

      <details className="pt-2 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          Xem dạng bảng
        </summary>
        <table className="mt-2 w-full text-xs">
          <tbody className="tabular-nums">
            {data.map((datum) => (
              <tr key={datum.label} className="border-t">
                <td className="py-1">{datum.label}</td>
                <td className="py-1 text-right">{formatVND(datum.value)}</td>
                <td className="py-1 text-right text-muted-foreground">
                  {share(datum.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
