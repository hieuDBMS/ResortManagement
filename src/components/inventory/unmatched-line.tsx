"use client";

import { Plus, Split, Trash2 } from "lucide-react";

import {
  ItemPicker,
  type PickerOption,
} from "@/components/inventory/item-picker";
import { Button } from "@/components/ui/button";
import { formatVND } from "@/lib/format";
import type { DraftLine } from "@/lib/inventory/document-draft";
import { similarItems } from "@/lib/inventory/receipt-scan";
import { formatStock } from "@/lib/inventory/stock";
import type { Item } from "@/lib/inventory/types";

/**
 * A line of a photographed receipt whose name is not in the catalogue (FR-I13):
 * choose the item it is, add it, or share its amount among the others when it is
 * no goods at all, such as delivery or tax.
 */
export function UnmatchedLine({
  line,
  options,
  onPick,
  onCreate,
  onSpread,
  onRemove,
}: {
  line: DraftLine;
  options: PickerOption[];
  onPick: (item: Item) => void;
  onCreate: (name: string) => void;
  /** Not given when there is no other line to add the amount to. */
  onSpread?: () => void;
  onRemove: () => void;
}) {
  const paper = line.paper ?? { name: "", quantity: 0, unit: "" };
  const similar = similarItems(
    paper.name,
    options.map((option) => option.item),
  );
  return (
    <li className="space-y-3 rounded-xl border border-status-warning p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Trên hóa đơn</p>
          <p className="font-medium">{paper.name}</p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatStock(paper.quantity, paper.unit)}
            {line.amount !== null ? ` · ${formatVND(line.amount)}` : ""}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-mt-1 -mr-1"
          aria-label={`Bỏ ${paper.name}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      <p className="text-sm">Đây là mặt hàng nào trong kho?</p>
      {similar.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {similar.map((item) => (
            <Button
              key={item.id}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-8 max-w-full rounded-full whitespace-normal pointer-coarse:min-h-11 pointer-coarse:px-4"
              onClick={() => onPick(item)}
            >
              {item.name}
            </Button>
          ))}
        </div>
      ) : null}
      <ItemPicker
        options={options}
        onPick={onPick}
        onCreate={onCreate}
        label={`Chọn mặt hàng cho ${paper.name}`}
        placeholder="Tìm mặt hàng khác"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="max-sm:flex-1"
          onClick={() => onCreate(paper.name)}
        >
          <Plus aria-hidden />
          Tạo mặt hàng mới
        </Button>
        {onSpread ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="max-sm:flex-1"
            title="Dùng cho phí giao hàng, thuế: cộng vào giá các mặt hàng khác theo tỷ lệ"
            onClick={onSpread}
          >
            <Split aria-hidden />
            Là phí, chia vào giá hàng
          </Button>
        ) : null}
      </div>
    </li>
  );
}
