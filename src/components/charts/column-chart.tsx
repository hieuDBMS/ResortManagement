"use client";

import { useState } from "react";

import { niceScale } from "@/lib/chart";
import { formatCompactVND, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ColumnSeries = { name: string; color: string };
export type ColumnDatum = { label: string; values: number[] };

/**
 * Grouped column chart for money (VND) with one baseline. Hovering or
 * focusing a group shows its values; "Xem dạng bảng" shows every number.
 */
export function ColumnChart({
  data,
  series,
  height = 220,
  showDifference = false,
  title,
}: {
  data: ColumnDatum[];
  series: ColumnSeries[];
  height?: number;
  /** For two series, also show series 1 minus series 2 in the tooltip and table. */
  showDifference?: boolean;
  /** Accessible name of the chart. */
  title: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const scale = niceScale(Math.max(...data.flatMap((d) => d.values)));
  // Label only every nth column when there are many, so labels never collide.
  const longest = Math.max(...data.map((d) => d.label.length));
  const labelStep = Math.ceil(
    data.length / (longest <= 3 ? 12 : longest <= 6 ? 6 : 4),
  );
  const pct = (value: number) => `${(value / scale.max) * 100}%`;

  return (
    <figure aria-label={title} className="space-y-3">
      {series.length > 1 ? (
        <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2.5 rounded-sm"
                style={{ background: s.color }}
              />
              {s.name}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex" style={{ height }}>
        <div aria-hidden className="relative w-14 shrink-0">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-2 translate-y-1/2 text-xs text-muted-foreground tabular-nums"
              style={{ bottom: pct(tick) }}
            >
              {formatCompactVND(tick)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {scale.ticks.map((tick) => (
            <div
              key={tick}
              aria-hidden
              className={cn(
                "absolute inset-x-0 border-t",
                tick === 0 ? "border-muted-foreground/40" : "border-border",
              )}
              style={{ bottom: pct(tick) }}
            />
          ))}
          <div className="absolute inset-0 flex items-end">
            {data.map((datum, index) => (
              <div
                key={datum.label}
                tabIndex={0}
                role="img"
                aria-label={`${datum.label}: ${series
                  .map((s, i) => `${s.name} ${formatVND(datum.values[i])}`)
                  .join(", ")}`}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className={cn(
                  "relative flex h-full min-w-0 flex-1 items-end justify-center gap-px rounded-sm px-px outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-0.5 sm:px-1",
                  active === index && "bg-muted/60",
                )}
              >
                {datum.values.map((value, i) => (
                  <div
                    key={series[i].name}
                    className="w-full max-w-6 rounded-t transition-[height] duration-500 motion-reduce:transition-none"
                    style={{ height: pct(value), background: series[i].color }}
                  />
                ))}
                {active === index ? (
                  <Tooltip
                    datum={datum}
                    series={series}
                    showDifference={showDifference}
                    alignRight={index >= data.length / 2}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden className="ml-14 flex text-xs text-muted-foreground">
        {data.map((datum, index) => (
          <span
            key={datum.label}
            className="flex min-w-0 flex-1 justify-center whitespace-nowrap"
          >
            {index % labelStep === 0 ? datum.label : ""}
          </span>
        ))}
      </div>

      <details className="text-sm print:hidden">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          Xem dạng bảng
        </summary>
        <table className="mt-2 w-full text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-medium">Kỳ</th>
              {series.map((s) => (
                <th key={s.name} className="py-1 text-right font-medium">
                  {s.name}
                </th>
              ))}
              {showDifference ? (
                <th className="py-1 text-right font-medium">Chênh lệch</th>
              ) : null}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {data.map((datum) => (
              <tr key={datum.label} className="border-t">
                <td className="py-1">{datum.label}</td>
                {datum.values.map((value, i) => (
                  <td key={series[i].name} className="py-1 text-right">
                    {formatVND(value)}
                  </td>
                ))}
                {showDifference ? (
                  <td className="py-1 text-right">
                    {formatVND(datum.values[0] - datum.values[1])}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Tooltip({
  datum,
  series,
  showDifference,
  alignRight,
}: {
  datum: ColumnDatum;
  series: ColumnSeries[];
  showDifference: boolean;
  alignRight: boolean;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute top-0 z-10 min-w-44 rounded-md border bg-popover p-2.5 text-xs text-popover-foreground shadow-md",
        alignRight ? "right-0" : "left-0",
      )}
    >
      <p className="mb-1.5 font-semibold">{datum.label}</p>
      {series.map((s, i) => (
        <p key={s.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              aria-hidden
              className="size-2 rounded-sm"
              style={{ background: s.color }}
            />
            {s.name}
          </span>
          <span className="tabular-nums">{formatVND(datum.values[i])}</span>
        </p>
      ))}
      {showDifference ? (
        <p className="mt-1 flex justify-between gap-4 border-t pt-1">
          <span className="text-muted-foreground">Chênh lệch</span>
          <span className="font-medium tabular-nums">
            {formatVND(datum.values[0] - datum.values[1])}
          </span>
        </p>
      ) : null}
    </div>
  );
}
