"use client";

import { useState } from "react";

import { ChartTable } from "@/components/charts/chart-table";
import { Readout } from "@/components/charts/readout";
import { useScrub } from "@/components/charts/use-scrub";
import { signedScale } from "@/lib/chart";
import { addDays } from "@/lib/finance/range";
import { formatCompactVND, formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A running total per day: a solid line for this period and a dashed one for
 * the period it is compared with, lined up by the nth day. Point at it (or
 * use the arrow keys) to read a day.
 */
export function CumulativeChart({
  title,
  from,
  days,
  current,
  previous,
  previousLabel,
}: {
  title: string;
  /** First day of the period, "YYYY-MM-DD". */
  from: string;
  /** Length of the whole period; `current` is shorter while it is running. */
  days: number;
  current: number[];
  previous: number[] | null;
  previousLabel?: string;
}) {
  const [tableOpen, setTableOpen] = useState(false);
  const count = Math.max(days, 2);
  // The other period can be a day or two longer (31 against 30 days).
  const before = previous?.slice(0, count) ?? null;
  const values = [...current, ...(before ?? [])];
  const scale = signedScale(Math.min(...values), Math.max(...values));
  const span = scale.max - scale.min;
  const x = (day: number) => (day / (count - 1)) * 100;
  const y = (value: number) => ((scale.max - value) / span) * 100;
  const path = (points: number[]) =>
    points
      .map(
        (v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(3)} ${y(v).toFixed(3)}`,
      )
      .join("");
  const last = current.length - 1;

  const { active, handlers } = useScrub(count, {
    start: last,
    centered: false,
  });
  /** The day being read: the one pointed at, or the latest. */
  const read = active ?? Math.max(0, last);

  const rows = [
    { name: "Kỳ này", points: current, dashed: false },
    ...(before
      ? [{ name: previousLabel ?? "Kỳ trước", points: before, dashed: true }]
      : []),
  ];
  const axisDays = [0, 0.25, 0.5, 0.75, 1].map((part) =>
    Math.round(part * (count - 1)),
  );

  return (
    <figure aria-label={title} className="space-y-3">
      <Readout
        label={`Đến ${formatDate(addDays(from, read))}`}
        aside={
          active === null ? (
            <span className="truncate">Chạm để xem từng ngày</span>
          ) : null
        }
        items={rows.map((row) => ({
          name: row.name,
          value: read < row.points.length ? formatVND(row.points[read]) : "—",
          mark: <LineKey dashed={row.dashed} />,
        }))}
      />
      <ul className="hidden flex-wrap gap-4 text-xs text-muted-foreground sm:flex print:flex">
        {rows.map((row) => (
          <li key={row.name} className="flex items-center gap-1.5">
            <LineKey dashed={row.dashed} />
            {row.name}
          </li>
        ))}
      </ul>

      <div className="flex h-55">
        <div aria-hidden className="relative w-11 shrink-0 sm:w-14">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-1.5 -translate-y-1/2 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums sm:right-2 sm:text-xs"
              style={{ top: `${y(tick)}%` }}
            >
              {formatCompactVND(tick)}
            </span>
          ))}
        </div>
        <div
          role="img"
          tabIndex={0}
          aria-label={`${title}: ${formatVND(current[last] ?? 0)} đến ${formatDate(addDays(from, Math.max(0, last)))}. Dùng phím mũi tên trái, phải để xem từng ngày.`}
          className="relative min-w-0 flex-1 touch-pan-y rounded-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
          {...handlers}
        >
          {scale.ticks.map((tick) => (
            <div
              key={tick}
              className={cn(
                "absolute inset-x-0 border-t",
                tick === 0 ? "border-muted-foreground/40" : "border-border",
              )}
              style={{ top: `${y(tick)}%` }}
            />
          ))}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {before ? (
              <path
                d={path(before)}
                fill="none"
                strokeWidth={2}
                strokeDasharray="5 4"
                vectorEffect="non-scaling-stroke"
                className="stroke-muted-foreground"
              />
            ) : null}
            <path
              d={path(current)}
              fill="none"
              strokeWidth={2.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-foreground"
            />
          </svg>
          {read < current.length ? (
            <span
              aria-hidden
              className="absolute size-2.5 -translate-1/2 rounded-full bg-foreground ring-2 ring-card"
              style={{ left: `${x(read)}%`, top: `${y(current[read])}%` }}
            />
          ) : null}
          {active !== null ? (
            <>
              <div
                aria-hidden
                className="absolute inset-y-0 border-l border-muted-foreground/60"
                style={{ left: `${x(active)}%` }}
              />
              <div
                className={cn(
                  "pointer-events-none absolute top-0 z-10 hidden min-w-44 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-float sm:block",
                  active > count / 2 ? "-translate-x-[calc(100%+8px)]" : "ml-2",
                )}
                style={{ left: `${x(active)}%` }}
              >
                <p className="mb-1.5 font-semibold">
                  Đến {formatDate(addDays(from, active))}
                </p>
                {rows.map((row) => (
                  <p
                    key={row.name}
                    className="flex items-center justify-between gap-4"
                  >
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <LineKey dashed={row.dashed} />
                      {row.name}
                    </span>
                    <span className="tabular-nums">
                      {active < row.points.length
                        ? formatVND(row.points[active])
                        : "—"}
                    </span>
                  </p>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div
        aria-hidden
        className="ml-11 flex justify-between text-xs text-muted-foreground sm:ml-14"
      >
        {axisDays.map((day, i) => (
          <span key={i}>{formatDate(addDays(from, day)).slice(0, 5)}</span>
        ))}
      </div>

      <ChartTable onToggle={setTableOpen}>
        {tableOpen ? (
          <table className="w-full text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium">Đến ngày</th>
                {rows.map((row) => (
                  <th key={row.name} className="py-1 text-right font-medium">
                    {row.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {current.map((value, day) => (
                <tr key={day} className="border-t">
                  <td className="py-1">{formatDate(addDays(from, day))}</td>
                  <td className="py-1 text-right">{formatVND(value)}</td>
                  {before ? (
                    <td className="py-1 text-right">
                      {day < before.length ? formatVND(before[day]) : "—"}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </ChartTable>
    </figure>
  );
}

function LineKey({ dashed }: { dashed: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "w-4 shrink-0 border-t-2",
        dashed ? "border-dashed border-muted-foreground" : "border-foreground",
      )}
    />
  );
}
