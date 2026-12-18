import type { Matrix, MatrixRow } from "@/lib/finance/report";
import { formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const money = (value: number) =>
  value === 0 ? "–" : number.format(value).replace("-", "−");

/** Categories × months. The first column stays in view when scrolling. */
export function MonthTable({ matrix }: { matrix: Matrix }) {
  const { months, income, expense, totals, beforeCapital } = matrix;
  const ratio = (net: number, base: number) =>
    base > 0 ? formatPercent(net / base).replace("-", "−") : "–";
  return (
    <div
      className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring"
      tabIndex={0}
      role="region"
      aria-label="Bảng thu chi theo tháng"
    >
      <table className="w-full min-w-max text-sm tabular-nums print:text-[8px]">
        <thead>
          <tr className="border-b text-xs text-muted-foreground print:text-[8px]">
            <HeadCell className="text-left">Đơn vị: ₫</HeadCell>
            {months.map((month) => (
              <th
                key={month}
                scope="col"
                className="px-3 py-2 text-right font-medium print:px-1 print:py-1"
              >
                {month}
              </th>
            ))}
            <th
              scope="col"
              className="px-3 py-2 text-right font-medium print:px-1 print:py-1"
            >
              Tổng
            </th>
          </tr>
        </thead>
        <tbody>
          {income.map((row) => (
            <Line key={`income-${row.label}`} row={row} />
          ))}
          <Line row={totals.income} strong />
          {expense.map((row) => (
            <Line key={`expense-${row.label}`} row={row} />
          ))}
          <Line row={totals.expense} strong />
          {beforeCapital ? <Line row={beforeCapital} /> : null}
          <Line row={totals.net} strong signed />
          <tr className="text-muted-foreground">
            <HeadCell>Tỷ lệ còn lại / tổng thu</HeadCell>
            {totals.net.values.map((net, i) => (
              <td
                key={months[i]}
                className="px-3 py-2 text-right print:px-1 print:py-1"
              >
                {ratio(net, totals.income.values[i])}
              </td>
            ))}
            <td className="px-3 py-2 text-right print:px-1 print:py-1">
              {ratio(totals.net.total, totals.income.total)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function HeadCell({
  className,
  children,
}: {
  className?: string;
  children: string;
}) {
  return (
    <th
      scope="row"
      className={cn(
        "sticky left-0 max-w-40 bg-card py-2 pr-3 text-left font-normal sm:max-w-none print:static print:py-1 print:pr-1",
        className,
      )}
    >
      {children}
    </th>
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
  const cell = (value: number) =>
    cn(
      "px-3 py-2 text-right print:px-1 print:py-1",
      signed && value < 0 && "text-destructive",
    );
  return (
    <tr className={cn("border-b", strong && "font-semibold")}>
      <HeadCell className={strong ? "font-semibold" : undefined}>
        {row.label}
      </HeadCell>
      {row.values.map((value, i) => (
        <td key={i} className={cell(value)} title={formatVND(value)}>
          {money(value)}
        </td>
      ))}
      <td className={cn(cell(row.total), "font-semibold")}>
        {money(row.total)}
      </td>
    </tr>
  );
}
