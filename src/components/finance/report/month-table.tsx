import type { ReactNode } from "react";

import { ScrollEnd } from "@/components/finance/report/scroll-end";
import type { Matrix, MatrixRow } from "@/lib/finance/report";
import { formatMillions, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const money = (value: number) =>
  value === 0 ? "–" : number.format(value).replace("-", "−");

const CELL = "px-2 py-2.5 text-right sm:px-3 sm:py-2 print:px-1 print:py-1";

/**
 * Categories × months. The first column stays in view when scrolling. A
 * phone shows millions, so that several months fit side by side.
 */
export function MonthTable({ matrix }: { matrix: Matrix }) {
  const { months, income, expense, totals, beforeCapital } = matrix;
  const ratio = (net: number, base: number) =>
    base > 0 ? formatPercent(net / base).replace("-", "−") : "–";
  return (
    <ScrollEnd label="Bảng thu chi theo tháng">
      <table className="w-full min-w-max text-xs tabular-nums sm:text-sm print:text-[8px]">
        <thead>
          <tr className="border-b text-xs text-muted-foreground print:text-[8px]">
            <HeadCell>
              <span className="sm:hidden">Triệu đồng</span>
              <span className="max-sm:hidden">Đơn vị: ₫</span>
            </HeadCell>
            {[...months, "Tổng"].map((month) => (
              <th
                key={month}
                scope="col"
                className={cn(CELL, "font-medium whitespace-nowrap")}
              >
                {/* The year in two digits leaves room for one more month. */}
                <span className="sm:hidden">{month.replace("/20", "/")}</span>
                <span className="max-sm:hidden">{month}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <Group label="Thu" color="var(--chart-1)" span={months.length + 1} />
          {income.map((row) => (
            <Line key={`income-${row.label}`} row={row} />
          ))}
          <Line row={totals.income} strong />
          <Group label="Chi" color="var(--chart-2)" span={months.length + 1} />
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
        "sticky left-0 z-[1] w-28 max-w-28 bg-card py-2 pr-2 text-left font-normal max-sm:shadow-[1px_0_0_var(--border)] sm:w-auto sm:max-w-none sm:pr-3 print:static print:py-1 print:pr-1",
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
      <span className="sm:hidden">{formatMillions(value)}</span>
      <span className="max-sm:hidden">{money(value)}</span>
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
