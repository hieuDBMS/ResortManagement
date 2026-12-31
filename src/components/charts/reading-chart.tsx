"use client";

import { useState } from "react";

import { ChartTable } from "@/components/charts/chart-table";
import { Readout } from "@/components/charts/readout";
import { useScrub } from "@/components/charts/use-scrub";
import { dayMonth } from "@/lib/calendar";
import { rangeScale } from "@/lib/chart";
import { addDays } from "@/lib/finance/range";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ReadingLine = {
  name: string;
  /** One place for each day of the chart; null where nothing was read. */
  points: (number | null)[];
  /** The second of two lines, or a forecast: told apart without a colour. */
  dashed?: boolean;
  /** A dot on every reading, where there are few of them. */
  dots?: boolean;
};

/**
 * Readings by day, such as the pH of a pond in the morning and in the afternoon, over the
 * range that is good. Days without a reading are bridged: the line goes to the next one.
 * Point at it, or use the arrow keys, to read a day.
 */
export function ReadingChart({
  title,
  from,
  days,
  lines,
  band,
  bandName,
  format,
  shown,
}: {
  title: string;
  /** The first day, "YYYY-MM-DD". */
  from: string;
  days: number;
  lines: ReadingLine[];
  /** What is good: a quiet area behind the lines. Null is no limit on that side. */
  band?: [low: number | null, high: number | null];
  bandName?: string;
  format: (value: number) => string;
  /** The day that is read until another is pointed at; the last one with a reading otherwise. */
  shown?: number;
}) {
  const [tableOpen, setTableOpen] = useState(false);
  const count = Math.max(days, 2);
  const values = [
    ...lines.flatMap(({ points }) => points.flatMap((v) => v ?? [])),
    ...(band ?? []).flatMap((v) => v ?? []),
  ];
  const scale = rangeScale(Math.min(...values), Math.max(...values));
  const x = (day: number) => (day / (count - 1)) * 100;
  const y = (value: number) =>
    ((scale.max - value) / (scale.max - scale.min)) * 100;
  const path = (points: ReadingLine["points"]) =>
    points
      .flatMap((v, i) =>
        v === null ? [] : [`${x(i).toFixed(3)} ${y(v).toFixed(3)}`],
      )
      .map((place, i) => (i === 0 ? "M" : "L") + place)
      .join("");
  const last =
    shown ??
    Math.max(
      0,
      ...lines.map(({ points }) => points.findLastIndex((v) => v !== null)),
    );

  const { active, handlers } = useScrub(count, {
    start: last,
    centered: false,
  });
  const read = active ?? last;
  const dayAt = (index: number) => formatDate(addDays(from, index));
  const say = (line: ReadingLine, day: number) => {
    const value = line.points[day] ?? null;
    return value === null ? "—" : format(value);
  };
  const axisDays = [0, 0.5, 1].map((part) => Math.round(part * (count - 1)));
  const withReadings = Array.from({ length: count }, (_, i) => i).filter(
    (day) => lines.some(({ points }) => (points[day] ?? null) !== null),
  );
  const top = band ? Math.max(0, y(band[1] ?? scale.max)) : 0;
  const bottom = band ? Math.min(100, y(band[0] ?? scale.min)) : 0;

  return (
    <figure aria-label={title} className="space-y-3">
      <Readout
        label={dayAt(read)}
        aside={active === null ? <span>Chạm để xem từng ngày</span> : null}
        items={lines.map((line) => ({
          name: line.name,
          value: say(line, read),
          mark: <LineKey dashed={line.dashed} />,
        }))}
      />
      <ul className="hidden flex-wrap gap-4 text-xs text-muted-foreground sm:flex print:flex">
        {lines.map((line) => (
          <li key={line.name} className="flex items-center gap-1.5">
            <LineKey dashed={line.dashed} />
            {line.name}
          </li>
        ))}
        {bandName ? (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-3 w-5 rounded-sm border border-foreground/15 bg-foreground/7"
            />
            {bandName}
          </li>
        ) : null}
      </ul>

      <div className="flex h-44">
        <div aria-hidden className="relative w-10 shrink-0">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-2 -translate-y-1/2 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums sm:text-xs"
              style={{ top: `${y(tick)}%` }}
            >
              {format(tick)}
            </span>
          ))}
        </div>
        <div
          role="img"
          tabIndex={0}
          aria-label={`${title}: ${lines
            .map((line) => `${line.name} ${say(line, last)}`)
            .join(
              ", ",
            )} ngày ${dayAt(last)}. Dùng phím mũi tên trái, phải để xem từng ngày.`}
          className="relative min-w-0 flex-1 touch-pan-y rounded-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
          {...handlers}
        >
          {band ? (
            <div
              aria-hidden
              className="absolute inset-x-0 rounded-sm bg-foreground/7"
              style={{ top: `${top}%`, height: `${bottom - top}%` }}
            />
          ) : null}
          {scale.ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 border-t border-border"
              style={{ top: `${y(tick)}%` }}
            />
          ))}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {lines.map((line) => (
              <path
                key={line.name}
                d={path(line.points)}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeDasharray={line.dashed ? "5 4" : undefined}
                vectorEffect="non-scaling-stroke"
                className={
                  line.dashed ? "stroke-muted-foreground" : "stroke-foreground"
                }
              />
            ))}
          </svg>
          {lines.flatMap((line) =>
            line.points.map((value, day) =>
              value !== null && (line.dots || day === read) ? (
                <span
                  key={`${line.name}-${day}`}
                  aria-hidden
                  className={cn(
                    "absolute size-2 -translate-1/2 rounded-full ring-2 ring-card",
                    line.dashed ? "bg-muted-foreground" : "bg-foreground",
                  )}
                  style={{ left: `${x(day)}%`, top: `${y(value)}%` }}
                />
              ) : null,
            ),
          )}
          {active !== null ? (
            <>
              <div
                aria-hidden
                className="absolute inset-y-0 border-l border-muted-foreground/60"
                style={{ left: `${x(active)}%` }}
              />
              <div
                className={cn(
                  "pointer-events-none absolute top-0 z-10 hidden min-w-36 rounded-xl pane p-2.5 text-xs text-popover-foreground sm:block",
                  active > count / 2 ? "-translate-x-[calc(100%+8px)]" : "ml-2",
                )}
                style={{ left: `${x(active)}%` }}
              >
                <p className="mb-1.5 font-semibold">{dayAt(active)}</p>
                {lines.map((line) => (
                  <p
                    key={line.name}
                    className="flex items-center justify-between gap-4"
                  >
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <LineKey dashed={line.dashed} />
                      {line.name}
                    </span>
                    <span className="tabular-nums">{say(line, active)}</span>
                  </p>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div
        aria-hidden
        className="ml-10 flex justify-between text-xs text-muted-foreground tabular-nums"
      >
        {axisDays.map((day, i) => (
          <span key={i}>{dayMonth(addDays(from, day))}</span>
        ))}
      </div>

      <ChartTable onToggle={setTableOpen}>
        {tableOpen ? (
          <table className="w-full text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium">Ngày</th>
                {lines.map((line) => (
                  <th key={line.name} className="py-1 text-right font-medium">
                    {line.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {withReadings.toReversed().map((day) => (
                <tr key={day} className="border-t">
                  <td className="py-1">{dayAt(day)}</td>
                  {lines.map((line) => (
                    <td key={line.name} className="py-1 text-right">
                      {say(line, day)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </ChartTable>
    </figure>
  );
}

const LineKey = ({ dashed = false }: { dashed?: boolean }) => (
  <span
    aria-hidden
    className={cn(
      "w-5 border-t-2",
      dashed ? "border-dashed border-muted-foreground" : "border-foreground",
    )}
  />
);
