"use client";

import { useScrub } from "@/components/charts/use-scrub";
import { tint } from "@/components/finance/report/heat";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { heatOf } from "@/lib/finance/day-book";
import type { MatrixRow } from "@/lib/finance/report";
import { formatCompactVND, formatShortMillions, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 md:grid-cols-[9rem_minmax(0,1fr)_5rem]";
const STRIP = "grid grid-cols-12 gap-[3px] md:gap-1";

/**
 * Which month brought what from every source of income (FR-F24). Rooms and meals come all
 * year, a harvest of rice or shrimp stands out as single months. A phone shows the amount
 * of the month under the finger; wider screens have room for all of them.
 */
export function SourceMonthsCard({
  rows,
  months,
}: {
  rows: MatrixRow[];
  /** "T1" to "T12", oldest first. */
  months: string[];
}) {
  // One source alone is the trend above.
  if (rows.length < 2) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Từng nguồn thu trong 12 tháng</CardTitle>
        <CardDescription>
          Ô càng đậm, tháng đó thu càng nhiều so với các tháng khác của chính
          nguồn ấy.
          <span className="md:hidden print:hidden"> Chạm để xem số tiền.</span>
          <span className="max-md:hidden"> Đơn vị: triệu đồng.</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div
          aria-hidden
          className={cn(
            ROW,
            "pb-1 text-xs text-muted-foreground max-md:hidden",
          )}
        >
          <span />
          <span className={cn(STRIP, "text-center")}>
            {months.map((month) => (
              <span key={month}>{month}</span>
            ))}
          </span>
          <span className="text-right">12 tháng</span>
        </div>
        <ul className="space-y-3 md:space-y-1">
          {rows.map((row) => (
            <SourceRow key={row.label} row={row} months={months} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function SourceRow({ row, months }: { row: MatrixRow; months: string[] }) {
  const { label, values, total } = row;
  const best = Math.max(...values);
  const { active, handlers } = useScrub(values.length, {
    start: values.length - 1,
    centered: true,
  });
  const described = values
    .flatMap((value, i) =>
      value > 0 ? [`${months[i]} ${formatCompactVND(value)}`] : [],
    )
    .join(", ");
  return (
    <li className={ROW}>
      <span className="truncate text-sm font-medium" title={label}>
        {label}
      </span>
      <span
        className="text-right text-sm font-semibold whitespace-nowrap tabular-nums md:order-2"
        title={formatVND(total)}
      >
        {active === null ? null : (
          <span className="md:hidden">
            <span className="font-normal text-muted-foreground">
              {months[active]}:
            </span>{" "}
            {formatVND(values[active])}
          </span>
        )}
        <span className={cn(active !== null && "max-md:hidden")}>
          {formatCompactVND(total)}
        </span>
      </span>
      <div
        role="img"
        tabIndex={0}
        aria-label={`${label}, 12 tháng ${formatCompactVND(total)}: ${described}`}
        className={cn(
          STRIP,
          "col-span-2 mt-1.5 touch-pan-y rounded-md outline-none select-none focus-visible:ring-2 focus-visible:ring-ring md:order-1 md:col-span-1 md:mt-0",
        )}
        {...handlers}
      >
        {values.map((value, i) => (
          <span
            key={months[i]}
            title={`${months[i]}: ${formatVND(value)}`}
            className={cn(
              "flex h-7 items-center justify-center rounded-[6px] border border-border/60 text-[11px] tabular-nums md:h-8 md:text-xs",
              value === 0 && "text-muted-foreground/70",
              active === i && "max-md:border-foreground",
            )}
            style={{ background: tint(heatOf(value, best)) }}
          >
            {/* Without room for amounts, a cell says which month it is. */}
            <span className="md:hidden">{months[i].slice(1)}</span>
            <span className="max-md:hidden">{formatShortMillions(value)}</span>
          </span>
        ))}
      </div>
    </li>
  );
}
