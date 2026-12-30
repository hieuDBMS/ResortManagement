"use client";

import { ChevronRight } from "lucide-react";

import { ChartTable } from "@/components/charts/chart-table";
import { Readout } from "@/components/charts/readout";
import { useScrub } from "@/components/charts/use-scrub";
import { niceScale } from "@/lib/chart";
import { RESULT, resultName, resultText } from "@/lib/finance/result";
import { formatCompactVND, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ColumnSeries = { name: string; color: string };
export type ColumnDatum = { label: string; values: number[] };

/**
 * Grouped column chart for money (VND) with one baseline. Pointing at a group,
 * sliding a finger over the chart or the arrow keys show its values; "Xem
 * dạng bảng" shows every number. With `onOpen` a click on a group leads further.
 */
export function ColumnChart({
  data,
  series,
  height = 220,
  showDifference = false,
  title,
  summary,
  onOpen,
  openLabel = "Xem",
}: {
  data: ColumnDatum[];
  series: ColumnSeries[];
  /** In pixels, or a length of CSS that can follow the screen. */
  height?: number | string;
  /** For two series, also show series 1 minus series 2 in the tooltip and table. */
  showDifference?: boolean;
  /** Accessible name of the chart. */
  title: string;
  /** Shown on a phone while no group is picked; the totals when left out. */
  summary?: ColumnDatum;
  onOpen?: (index: number) => void;
  /** What a click does, e.g. "Mở ngày". */
  openLabel?: string;
}) {
  const { active, handlers } = useScrub(data.length, {
    start: data.length - 1,
    centered: true,
    onOpen,
  });
  const scale = niceScale(Math.max(...data.flatMap((d) => d.values)));
  // Label only every nth column when there are many, so labels never collide.
  const longest = Math.max(...data.map((d) => d.label.length));
  const labelStep = Math.ceil(
    data.length / (longest <= 3 ? 12 : longest <= 6 ? 6 : 4),
  );
  const pct = (value: number) => `${(value / scale.max) * 100}%`;
  const shown = active === null ? null : data[active];
  const { label, values } = shown ??
    summary ?? {
      label: "Tổng cộng",
      values: series.map((_, i) =>
        data.reduce((sum, d) => sum + d.values[i], 0),
      ),
    };
  const describe = (datum: ColumnDatum) =>
    `${datum.label}: ${series
      .map((s, i) => `${s.name} ${formatVND(datum.values[i])}`)
      .join(", ")}`;

  return (
    <figure aria-label={title} className="space-y-3">
      <Readout
        label={label}
        note={
          shown && showDifference
            ? `chênh lệch ${formatCompactVND(values[0] - values[1])}`
            : undefined
        }
        aside={
          active === null ? (
            <span className="truncate">Chạm để xem từng cột</span>
          ) : onOpen ? (
            <button
              type="button"
              onClick={() => onOpen(active)}
              className="-my-3 -mr-2 flex shrink-0 items-center gap-0.5 rounded-md px-2 py-3 font-medium text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {openLabel}
              <ChevronRight aria-hidden className="size-3.5" />
            </button>
          ) : null
        }
        items={series.map((s, i) => ({
          name: s.name,
          value: formatVND(values[i]),
          mark: (
            <span
              aria-hidden
              className="size-2.5 rounded-sm"
              style={{ background: s.color }}
            />
          ),
        }))}
      />
      {series.length > 1 ? (
        <ul className="hidden flex-wrap gap-4 text-xs text-muted-foreground sm:flex print:flex">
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
        <div aria-hidden className="relative w-11 shrink-0 sm:w-14">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-1.5 translate-y-1/2 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums sm:right-2 sm:text-xs"
              style={{ bottom: pct(tick) }}
            >
              {formatCompactVND(tick)}
            </span>
          ))}
        </div>
        <div
          role="img"
          tabIndex={0}
          aria-label={`${title}. ${shown ? describe(shown) : `Dùng phím mũi tên trái, phải để xem từng cột${onOpen ? ", Enter để mở" : ""}.`}`}
          className={cn(
            "relative min-w-0 flex-1 touch-pan-y rounded-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-ring",
            onOpen ? "cursor-pointer" : "cursor-default",
          )}
          {...handlers}
        >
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
                className={cn(
                  "relative flex h-full min-w-0 flex-1 items-end justify-center gap-px rounded-sm px-px sm:gap-0.5 sm:px-1",
                  active === index && "bg-muted",
                )}
              >
                {datum.values.map((value, i) => (
                  <div
                    key={series[i].name}
                    className="w-full max-w-6 rounded-t-[3px] sm:rounded-t"
                    style={{ height: pct(value), background: series[i].color }}
                  />
                ))}
                {active === index ? (
                  <Tooltip
                    datum={datum}
                    series={series}
                    showDifference={showDifference}
                    alignRight={index >= data.length / 2}
                    hint={onOpen ? `Bấm để ${openLabel.toLowerCase()}` : null}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div
        aria-hidden
        className="ml-11 flex text-[10px] text-muted-foreground sm:ml-14 sm:text-xs"
      >
        {data.map((datum, index) => (
          <span
            key={datum.label}
            className={cn(
              "flex min-w-0 flex-1 justify-center whitespace-nowrap",
              // A label wider than its column would stick out at the end.
              labelStep > 1 && "last:justify-end",
            )}
          >
            {index % labelStep === 0 ? datum.label : ""}
          </span>
        ))}
      </div>

      <ChartTable>
        <table className="w-full text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-medium">Kỳ</th>
              {series.map((s) => (
                <th key={s.name} className="py-1 text-right font-medium">
                  {s.name}
                </th>
              ))}
              {showDifference ? (
                <th className="py-1 text-right font-medium">{RESULT}</th>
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
                    {resultText(datum.values[0] - datum.values[1])}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </ChartTable>
    </figure>
  );
}

function Tooltip({
  datum,
  series,
  showDifference,
  alignRight,
  hint,
}: {
  datum: ColumnDatum;
  series: ColumnSeries[];
  showDifference: boolean;
  alignRight: boolean;
  hint: string | null;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute top-0 z-10 hidden min-w-44 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-float sm:block",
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
          <span className="text-muted-foreground">
            {resultName(datum.values[0] - datum.values[1])}
          </span>
          <span className="font-medium tabular-nums">
            {formatVND(Math.abs(datum.values[0] - datum.values[1]))}
          </span>
        </p>
      ) : null}
      {hint ? (
        <p className="mt-1.5 text-muted-foreground pointer-coarse:hidden">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
