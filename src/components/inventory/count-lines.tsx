"use client";

import { Input } from "@/components/ui/input";
import { formatCompactVND, formatDate } from "@/lib/format";
import type { CountRow } from "@/lib/inventory/document-draft";
import {
  formatDifference,
  formatStock,
  parseStockQuantity,
  round3,
} from "@/lib/inventory/stock";
import { cn } from "@/lib/utils";

/** Counted minus booked; null while nothing valid is typed. */
export function countDifference(row: CountRow, counted: string | undefined) {
  const quantity = parseStockQuantity(counted ?? "");
  return quantity === null ? null : round3(quantity - row.booked);
}

/** How far a count is, and what the differences are worth. */
export function countSummary(
  rows: CountRow[],
  counted: Record<string, string>,
) {
  const differences = rows.map((row) => ({
    row,
    difference: countDifference(row, counted[row.key]),
  }));
  const wrong = differences.filter(({ difference }) => difference);
  return {
    done: differences.filter(({ difference }) => difference !== null).length,
    wrong: wrong.length,
    value: Math.round(
      wrong.reduce(
        (sum, { row, difference }) => sum + difference! * row.cost,
        0,
      ),
    ),
  };
}

/**
 * The counting sheet of a warehouse, grouped like the shelves. Only rows with a
 * number are recorded, so a part of the warehouse can be counted too.
 */
export function CountLines({
  rows,
  counted,
  onCount,
}: {
  rows: CountRow[];
  counted: Record<string, string>;
  onCount: (key: string, value: string) => void;
}) {
  const { done, wrong } = countSummary(rows, counted);
  const share = rows.length > 0 ? done / rows.length : 0;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="flex justify-between text-sm tabular-nums">
          <span className="font-medium">
            Đã đếm {done}/{rows.length}
          </span>
          <span className="text-muted-foreground">
            {wrong > 0 ? `${wrong} dòng lệch` : "Chưa có dòng lệch"}
          </span>
        </p>
        <div
          role="progressbar"
          aria-label="Tiến độ kiểm kê"
          aria-valuenow={Math.round(share * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full origin-left rounded-full bg-chart-1 transition-transform"
            style={{ transform: `scaleX(${share})` }}
          />
        </div>
      </div>
      <ol
        className="divide-y rounded-xl border"
        onKeyDown={(event) => {
          const target = event.target as HTMLElement;
          if (event.key !== "Enter" || target.tagName !== "INPUT") return;
          // On to the next shelf instead of saving half a count.
          event.preventDefault();
          target
            .closest("li")
            ?.nextElementSibling?.querySelector<HTMLInputElement>("input")
            ?.focus();
        }}
      >
        {rows.map((row, index) => {
          const difference = countDifference(row, counted[row.key]);
          const value = counted[row.key] ?? "";
          const first =
            index === 0 || rows[index - 1].item.category !== row.item.category;
          return (
            <li key={row.key}>
              {first ? (
                <p className="border-b bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  {row.item.category}
                </p>
              ) : null}
              <div className="flex items-center gap-3 px-3 py-2.5">
                <label htmlFor={`count-${row.key}`} className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {row.item.name}
                  </span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    Sổ: {formatStock(row.booked, row.item.base_unit)}
                    {row.expiry_date
                      ? ` · HSD ${formatDate(row.expiry_date)}`
                      : ""}
                    {row.lot_no ? ` · lô ${row.lot_no}` : ""}
                  </span>
                </label>
                <span
                  className={cn(
                    "w-16 shrink-0 text-right text-xs font-medium tabular-nums",
                    difference
                      ? difference < 0
                        ? "text-destructive"
                        : "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {difference === null ? (
                    ""
                  ) : difference === 0 ? (
                    "Khớp"
                  ) : (
                    <>
                      {formatDifference(difference)}
                      <span className="block font-normal text-muted-foreground">
                        {formatCompactVND(Math.round(difference * row.cost))}
                      </span>
                    </>
                  )}
                </span>
                <Input
                  id={`count-${row.key}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Đếm"
                  aria-invalid={value !== "" && difference === null}
                  className="w-20 shrink-0 text-right tabular-nums"
                  value={value}
                  onChange={(event) => onCount(row.key, event.target.value)}
                />
              </div>
            </li>
          );
        })}
        {rows.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">
            Kho này chưa có hàng theo sổ. Tìm mặt hàng ở trên để ghi hàng đếm
            được.
          </li>
        ) : null}
      </ol>
    </div>
  );
}
