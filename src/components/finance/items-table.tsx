"use client";

import { ChevronDown } from "lucide-react";

import {
  formatPriceLine,
  formatQuantity,
  goodsOf,
  itemAmount,
  itemsTotal,
  type LineItem,
} from "@/lib/finance/items";
import { formatUnitPrice, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "8 món: Nước suối, Ép thơm bưởi…" under a record of a list; a tap opens the prices. */
export function ItemsToggle({
  items,
  number,
  open,
  onToggle,
}: {
  items: LineItem[];
  /** Number of the record, for people who do not see the row. */
  number: string;
  open: boolean;
  onToggle: () => void;
}) {
  const goods = goodsOf(items);
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`Giá ${goods.length} món của ${number}`}
      onClick={onToggle}
      className="flex max-w-80 min-w-0 items-center gap-1 rounded-sm py-0.5 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:-mb-2 pointer-coarse:min-h-10 stacked:max-w-full"
    >
      <ChevronDown
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 transition-transform",
          open && "rotate-180",
        )}
      />
      <span className="shrink-0 font-medium">{goods.length} món:</span>
      <span className="truncate">
        {goods.map((item) => item.name).join(", ")}
      </span>
    </button>
  );
}

const CELL = "py-1.5 pr-3 text-right whitespace-nowrap tabular-nums";
/** A narrow place says "3 × 15.000 ₫" under the name instead of in columns. */
const WIDE_ONLY = "@max-md:hidden";

/** Read-only price list of an income or expense, in the columns of a printed bill. */
export function ItemsTable({ items }: { items: LineItem[] }) {
  return (
    <div className="@container">
      <table className="w-full text-sm">
        <caption className="sr-only">Giá các món</caption>
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-1 pr-3 text-left font-medium">
              Tên món
            </th>
            {["Số lượng", "Đơn giá"].map((title) => (
              <th
                key={title}
                scope="col"
                className={cn("py-1 pr-3 text-right font-medium", WIDE_ONLY)}
              >
                {title}
              </th>
            ))}
            <th scope="col" className="py-1 text-right font-medium">
              Thành tiền
            </th>
          </tr>
        </thead>
        <tbody className="divide-y border-y">
          {items.map((item, index) => (
            <tr key={index} className="align-top">
              <td className="py-1.5 pr-3 whitespace-normal">
                {item.name}
                <span className="block text-xs text-muted-foreground tabular-nums @md:hidden">
                  {formatPriceLine(item)}
                </span>
              </td>
              <td className={cn(CELL, WIDE_ONLY)}>{formatQuantity(item)}</td>
              <td className={cn(CELL, WIDE_ONLY)}>
                {formatUnitPrice(item.unit_price)}
              </td>
              <td className={cn(CELL, "pr-0")}>
                {formatVND(itemAmount(item))}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-medium">
            <th scope="row" className="py-1.5 text-left font-medium">
              Tổng cộng
            </th>
            <td className={WIDE_ONLY} />
            <td className={WIDE_ONLY} />
            <td className={cn(CELL, "pr-0")}>{formatVND(itemsTotal(items))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
