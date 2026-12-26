"use client";

import { PackageMinus } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { SaleDocument, SaleItem } from "@/lib/inventory/sales";
import { formatStock } from "@/lib/inventory/stock";

/** The parts of the list of incomes that speak of the stock (FR-I15). */

/** Above the list: goods that were sold and are still in the book. */
export function StockToTake({
  count,
  pending,
  onTake,
}: {
  count: number;
  pending: boolean;
  onTake: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-status-warning px-3 py-2 text-sm print:hidden"
    >
      <PackageMinus aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 basis-48">
        {count} khoản thu có hàng bán ra chưa trừ kho.
      </span>
      <Button size="sm" variant="outline" disabled={pending} onClick={onTake}>
        {pending ? "Đang trừ..." : "Trừ kho"}
      </Button>
    </div>
  );
}

/** Under the prices of an income: what left the stock with it. */
export function StockTakenLine({
  document,
  items,
}: {
  document?: SaleDocument;
  items: SaleItem[];
}) {
  if (!document) return null;
  const names = document.lines.map(({ item_id, quantity }) => {
    const item = items.find(({ id }) => id === item_id);
    return `${formatStock(quantity, item?.base_unit)} ${item?.name ?? "mặt hàng khác"}`;
  });
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      Đã trừ kho ({document.number}): {names.join(", ")}.
    </p>
  );
}
