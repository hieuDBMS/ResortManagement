"use client";

import { Trash2 } from "lucide-react";

import {
  MoneyInput,
  NativeSelect,
  PriceInput,
} from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { priceFromAmount } from "@/lib/finance/items";
import { formatDate, formatVND } from "@/lib/format";
import {
  baseQuantity,
  lineTotal,
  type DraftLine,
} from "@/lib/inventory/document-draft";
import {
  formatStock,
  parseStockQuantity,
  round3,
  unitsOf,
} from "@/lib/inventory/stock";
import type { Item, Lot, StockDocumentType } from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

const lotValue = (lot: Pick<Lot, "lot_no" | "expiry_date">) =>
  `${lot.expiry_date ?? ""}|${lot.lot_no ?? ""}`;

/** A date or a large sum does not fit in half of a 320 px screen. */
const WIDE_ON_SMALL = "max-[359px]:col-span-2";

/** One item of a receipt, issue or transfer. */
export function DocumentLineCard({
  type,
  line,
  item,
  available,
  others,
  lots,
  onChange,
  onRemove,
  onNext,
  onAddUnit,
}: {
  type: Exclude<StockDocumentType, "count">;
  line: DraftLine;
  item: Item;
  /** In stock in the warehouse, in the base unit. */
  available: number;
  /** What the other lines of the document take of the same item. */
  others: number;
  lots: Lot[];
  onChange: (patch: Partial<DraftLine>) => void;
  onRemove: () => void;
  /** Enter in the quantity: on to the next item. */
  onNext: () => void;
  /** Gives the item a unit that the receipt uses and it does not have. */
  onAddUnit: (unit: string) => void;
}) {
  const id = `line-${line.key}`;
  const receipt = type === "receipt";
  // Empty for an item that was created from this form a moment ago.
  const written = line.unit || item.base_unit;
  const unit =
    unitsOf(item).find((u) => u.name.toLowerCase() === written.toLowerCase())
      ?.name ?? "";
  const base = unit ? baseQuantity(line, item) : 0;
  const quantity = parseStockQuantity(line.quantity, receipt ? 2 : 3);
  const chosen = lots.find((lot) => lotValue(lot) === lotValue(line));
  const left = round3((chosen?.quantity ?? available - others) - base);
  const after = receipt ? round3(available + base) : left;
  const converted = unit !== item.base_unit && base > 0;
  const total = lineTotal(line);
  const price =
    line.amount !== null
      ? quantity
        ? priceFromAmount(line.amount, quantity)
        : null
      : line.unit_price;

  return (
    <li className="space-y-3 rounded-xl border p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{item.name}</p>
          <p className="text-xs text-muted-foreground">
            {item.sku} · {item.category}
          </p>
          {line.paper ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Trên hóa đơn: {line.paper.name},{" "}
              {formatStock(line.paper.quantity, line.paper.unit)}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-mt-1 -mr-1"
          aria-label={`Bỏ ${item.name}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>

      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          receipt && "sm:grid-cols-[5.5rem_9.5rem_1fr_1fr]",
        )}
      >
        <Labelled id={`${id}-quantity`} label="Số lượng">
          <Input
            id={`${id}-quantity`}
            data-line={line.key}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            aria-invalid={
              (line.quantity !== "" && !quantity) || (!receipt && left < 0)
            }
            className="text-right tabular-nums"
            value={line.quantity}
            onChange={(event) => onChange({ quantity: event.target.value })}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              onNext();
            }}
          />
        </Labelled>
        <Labelled id={`${id}-unit`} label="Đơn vị">
          <NativeSelect
            id={`${id}-unit`}
            value={unit}
            placeholder={unit ? undefined : "Chọn đơn vị"}
            aria-invalid={!unit}
            onChange={(event) => onChange({ unit: event.target.value })}
            options={unitsOf(item).map(({ name, factor }) => ({
              value: name,
              label:
                factor === 1
                  ? name
                  : `${name} (${formatStock(factor, item.base_unit)})`,
            }))}
          />
        </Labelled>
        {receipt ? (
          <>
            <Labelled
              id={`${id}-price`}
              label={unit ? `Đơn giá / ${unit}` : "Đơn giá"}
              className={WIDE_ON_SMALL}
            >
              <PriceInput
                id={`${id}-price`}
                placeholder="0"
                value={price}
                onValueChange={(unit_price) =>
                  onChange({ unit_price, amount: null })
                }
              />
            </Labelled>
            <Labelled
              id={`${id}-amount`}
              label="Thành tiền"
              className={WIDE_ON_SMALL}
            >
              <MoneyInput
                id={`${id}-amount`}
                name={`${id}-amount`}
                placeholder="0"
                value={total}
                onValueChange={(amount) =>
                  onChange({ amount, unit_price: null })
                }
              />
            </Labelled>
          </>
        ) : null}
      </div>

      {!unit ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p role="alert" className="flex-1 basis-48 text-destructive">
            Mặt hàng này chưa có đơn vị “{written}”.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onAddUnit(written)}
          >
            Khai báo 1 {written} = ?
          </Button>
        </div>
      ) : null}

      {receipt && item.track_expiry ? (
        <div className="grid grid-cols-2 gap-3">
          <Labelled
            id={`${id}-expiry`}
            label="Hạn sử dụng"
            className={WIDE_ON_SMALL}
          >
            <Input
              id={`${id}-expiry`}
              type="date"
              required
              value={line.expiry_date}
              onChange={(event) =>
                onChange({ expiry_date: event.target.value })
              }
            />
          </Labelled>
          <Labelled
            id={`${id}-lot`}
            label="Số lô (nếu có)"
            className={WIDE_ON_SMALL}
          >
            <Input
              id={`${id}-lot`}
              autoComplete="off"
              maxLength={60}
              value={line.lot_no}
              onChange={(event) => onChange({ lot_no: event.target.value })}
            />
          </Labelled>
        </div>
      ) : null}

      {!receipt && lots.length > 0 ? (
        <Labelled id={`${id}-lot`} label="Lấy từ lô">
          <NativeSelect
            id={`${id}-lot`}
            value={chosen ? lotValue(chosen) : ""}
            onChange={(event) => {
              const lot = lots.find((l) => lotValue(l) === event.target.value);
              onChange({
                lot_no: lot?.lot_no ?? "",
                expiry_date: lot?.expiry_date ?? "",
              });
            }}
            placeholder="Tự động: hết hạn trước xuất trước"
            options={lots.map((lot) => ({
              value: lotValue(lot),
              label: [
                lot.expiry_date ? `HSD ${formatDate(lot.expiry_date)}` : null,
                lot.lot_no ? `lô ${lot.lot_no}` : null,
                `còn ${formatStock(lot.quantity, item.base_unit)}`,
              ]
                .filter(Boolean)
                .join(" · "),
            }))}
          />
        </Labelled>
      ) : null}

      <p
        className={cn(
          "flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground tabular-nums",
          (receipt ? after : left) < 0 && "font-medium text-destructive",
        )}
      >
        <span>
          {!receipt && left < 0
            ? `Không đủ hàng: ${chosen ? "lô này" : "kho"} chỉ còn ${formatStock(left + base, item.base_unit)}`
            : receipt && after < 0
              ? `Đã xuất đi nhiều hơn số này, thiếu ${formatStock(-after, item.base_unit)}`
              : receipt && available < 0
                ? `Sau khi sửa, kho còn ${formatStock(after, item.base_unit)}`
                : `Tồn ${formatStock(available, item.base_unit)}${base > 0 && !chosen ? ` → ${receipt ? "thành" : "còn"} ${formatStock(after, item.base_unit)}` : ""}`}
        </span>
        {converted ? <span>= {formatStock(base, item.base_unit)}</span> : null}
        {receipt && converted && total ? (
          <span>
            {formatVND(Math.round(total / base))} / {item.base_unit}
          </span>
        ) : null}
      </p>
    </li>
  );
}

function Labelled({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label
        htmlFor={id}
        className="block truncate text-xs font-normal text-muted-foreground"
      >
        {label}
      </Label>
      {children}
    </div>
  );
}
