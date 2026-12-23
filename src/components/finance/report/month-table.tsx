import { ChevronLeft } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { ScrollEnd } from "@/components/finance/report/scroll-end";
import type { Matrix, MatrixRow } from "@/lib/finance/report";
import { formatMillions, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const money = (value: number) =>
  value === 0 ? "–" : number.format(value).replace("-", "−");

/**
 * How many months stand beside the names (`--first`) at a width of the card, in whole
 * columns only: half a column would show "22,2" as "2,2". From `@lg` on there is room
 * for full amounts, below it they are in millions.
 */
const FIT = cn(
  "[--first:6.5rem] [--fit:3] @min-[18.25rem]:[--fit:4] @min-[21.25rem]:[--fit:5] @min-[24.25rem]:[--fit:6] @min-[27.25rem]:[--fit:7]",
  "@lg:[--first:10rem] @lg:[--fit:3] @min-[37rem]:[--fit:4] @min-[43.75rem]:[--fit:5] @min-[50.5rem]:[--fit:6] @min-[57.25rem]:[--fit:7]",
  "@min-[64rem]:[--fit:8] @min-[70.75rem]:[--fit:9] @min-[77.5rem]:[--fit:10] @min-[84.25rem]:[--fit:11] @min-[91rem]:[--fit:12] @min-[97.75rem]:[--fit:13]",
  "[--column:calc((100cqw_-_var(--first))_/_min(var(--fit),var(--columns)))]",
);

const CELL =
  "px-1 py-2.5 text-right last:pr-0 @lg:px-1.5 @lg:py-2 print:px-1 print:py-1";

/**
 * Categories × months. The first column stays in view when scrolling, which goes from
 * column to column.
 */
export function MonthTable({ matrix }: { matrix: Matrix }) {
  const { months, income, expense, totals, beforeCapital } = matrix;
  const ratio = (net: number, base: number) =>
    base > 0 ? formatPercent(net / base).replace("-", "−") : "–";
  const columns = months.length + 1;
  return (
    <div className="@container">
      <ScrollEnd
        // Another period starts at its own newest month.
        key={months.join()}
        label="Bảng thu chi theo tháng"
        className={cn(
          "group/months snap-x snap-mandatory scroll-pl-(--first)",
          FIT,
        )}
        style={{ "--columns": columns } as CSSProperties}
      >
        <table className="w-[calc(var(--first)+var(--columns)*var(--column))] table-fixed text-xs tabular-nums @lg:text-sm print:w-full print:table-auto print:text-[8px]">
          <colgroup>
            <col className="w-(--first) print:w-auto" />
            <col span={columns} className="w-(--column) print:w-auto" />
          </colgroup>
          <thead>
            <tr className="border-b text-xs text-muted-foreground print:text-[8px]">
              <HeadCell>
                <span className="flex items-center justify-between gap-1">
                  <span className="@lg:hidden">Triệu đồng</span>
                  <span className="@max-lg:hidden">Đơn vị: ₫</span>
                  {/* Older months are under the names. */}
                  <ChevronLeft
                    className="size-3.5 shrink-0 opacity-0 group-data-more/months:opacity-100 print:hidden"
                    aria-hidden
                  />
                </span>
              </HeadCell>
              {[...months, "Tổng"].map((month) => (
                <th
                  key={month}
                  scope="col"
                  className={cn(
                    CELL,
                    "snap-start font-medium whitespace-nowrap",
                  )}
                >
                  {/* The year in two digits leaves room for one more month. */}
                  <span className="text-[0.6875rem] @lg:hidden">
                    {month.replace("/20", "/")}
                  </span>
                  <span className="@max-lg:hidden">{month}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <Group label="Thu" color="var(--chart-1)" span={columns} />
            {income.map((row) => (
              <Line key={`income-${row.label}`} row={row} />
            ))}
            <Line row={totals.income} strong />
            <Group label="Chi" color="var(--chart-2)" span={columns} />
            {expense.map((row) => (
              <Line key={`expense-${row.label}`} row={row} />
            ))}
            <Line row={totals.expense} strong />
            {beforeCapital ? <Line row={beforeCapital} /> : null}
            <Line row={totals.net} strong signed />
            <tr className="text-muted-foreground">
              <HeadCell>Tỷ lệ còn lại / tổng thu</HeadCell>
              {totals.net.values.map((net, i) => (
                <td key={months[i]} className={CELL}>
                  {ratio(net, totals.income.values[i])}
                </td>
              ))}
              <td className={CELL}>
                {ratio(totals.net.total, totals.income.total)}
              </td>
            </tr>
          </tbody>
        </table>
      </ScrollEnd>
    </div>
  );
}

function HeadCell({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <th
      scope="row"
      className={cn(
        "sticky left-0 z-[1] bg-card py-2 pr-2 text-left font-normal print:static print:py-1 print:pr-1",
        // The shade of the names on the months that are under them.
        "after:pointer-events-none after:absolute after:inset-y-0 after:left-full after:w-3 after:bg-linear-to-r after:from-foreground/12 after:to-transparent after:opacity-0 group-data-more/months:after:opacity-100 print:after:hidden",
        className,
      )}
    >
      {children}
    </th>
  );
}

function Group({
  label,
  color,
  span,
}: {
  label: string;
  color: string;
  span: number;
}) {
  return (
    <tr className="border-b">
      <HeadCell className="pt-4 font-semibold">
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2.5 rounded-sm"
            style={{ background: color }}
          />
          {label}
        </span>
      </HeadCell>
      <td colSpan={span} />
    </tr>
  );
}

function Line({
  row,
  strong = false,
  signed = false,
}: {
  row: MatrixRow;
  strong?: boolean;
  /** Colour negative amounts. */
  signed?: boolean;
}) {
  const cell = (value: number, key: number | string, total = false) => (
    <td
      key={key}
      title={formatVND(value)}
      className={cn(
        CELL,
        signed && value < 0 && "text-destructive",
        total && "font-semibold",
      )}
    >
      <span className="@lg:hidden">{formatMillions(value)}</span>
      <span className="@max-lg:hidden">{money(value)}</span>
    </td>
  );
  return (
    <tr className={cn("border-b", strong && "font-semibold")}>
      <HeadCell className={strong ? "font-semibold" : undefined}>
        {row.label}
      </HeadCell>
      {row.values.map((value, i) => cell(value, i))}
      {cell(row.total, "total", true)}
    </tr>
  );
}
