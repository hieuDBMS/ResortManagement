"use client";

import { Percent, Plus, Trash2 } from "lucide-react";
import { useRef, type Dispatch, type SetStateAction } from "react";

import { MoneyInput, PriceInput } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  formatQuantity,
  itemAmount,
  itemsTotal,
  parseQuantity,
  priceFromAmount,
  type ExpenseItem,
} from "@/lib/finance/items";
import { formatUnitPrice, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** An item while it is being typed; nothing has to be valid yet. */
export type DraftItem = {
  key: number;
  name: string;
  quantity: string;
  unit: string;
  /** Always positive here; `discount` gives the sign. */
  unit_price: number | null;
  /** Set when the line total leads and the price follows from it (FR-E07). */
  amount: number | null;
  discount: boolean;
};

/** An item as the form sends it: null where nothing valid was typed yet. */
export type SentItem = Omit<ExpenseItem, "quantity" | "unit_price"> & {
  quantity: number | null;
  unit_price: number | null;
};

export const toDraftItems = (items: SentItem[]): DraftItem[] =>
  items.map(({ name, quantity, unit, unit_price }, key) => ({
    key,
    name,
    quantity: String(quantity ?? "").replace(".", ","),
    unit,
    unit_price: unit_price === null ? null : Math.abs(unit_price),
    // A price with decimals came from a line total.
    amount:
      unit_price === null || quantity === null || Number.isInteger(unit_price)
        ? null
        : Math.abs(itemAmount({ quantity, unit_price })),
    discount: unit_price !== null && unit_price < 0,
  }));

export const blankItem = (key = 0): DraftItem => ({
  key,
  name: "",
  quantity: "1",
  unit: "",
  unit_price: null,
  amount: null,
  discount: false,
});

const isBlank = (item: DraftItem) =>
  !item.name.trim() && item.unit_price === null && item.amount === null;

/** Price of one, positive: as typed, or the typed line total ÷ quantity. */
function draftPrice({ amount, quantity, unit_price }: DraftItem) {
  if (amount === null) return unit_price;
  const count = parseQuantity(quantity);
  return count === null ? null : priceFromAmount(amount, count);
}

function readDraft(draft: DraftItem) {
  const price = draftPrice(draft);
  return {
    name: draft.name.trim(),
    quantity: parseQuantity(draft.quantity),
    unit: draft.unit.trim(),
    unit_price: price !== null && draft.discount ? -price : price,
  };
}

/** What is sent on save; empty rows are left out, half-filled ones refused. */
export const toSentItems = (drafts: DraftItem[]): SentItem[] =>
  drafts.filter((item) => !isBlank(item)).map(readDraft);

/** Line total, positive also for a discount; null while nothing is known. */
function draftAmount(draft: DraftItem) {
  const { amount, unit_price } = draft;
  if (amount !== null || unit_price === null) return amount;
  return itemAmount({
    quantity: parseQuantity(draft.quantity) ?? 0,
    unit_price,
  });
}

export const draftTotal = (drafts: DraftItem[]) =>
  drafts.reduce(
    (sum, item) => sum + (item.discount ? -1 : 1) * (draftAmount(item) ?? 0),
    0,
  );

const nextKey = (drafts: DraftItem[]) =>
  Math.max(-1, ...drafts.map((item) => item.key)) + 1;

/** One line from tablet width up, two lines on a phone. */
const GRID =
  "grid grid-cols-[4rem_4.5rem_minmax(0,1fr)_2.25rem] gap-2 sm:grid-cols-[minmax(0,1fr)_4rem_4.5rem_7.5rem_8.5rem_2.25rem] sm:items-center";

/**
 * The items of an expense: name, quantity, unit and price (FR-E06). Their
 * total is the amount of the expense, so it is never typed.
 */
export function ExpenseItemsEditor({
  items,
  setItems,
  expected,
  onAcceptTotal,
  error,
}: {
  items: DraftItem[];
  setItems: Dispatch<SetStateAction<DraftItem[]>>;
  /** Total of the receipt; a difference must be settled before saving. */
  expected?: number;
  onAcceptTotal: () => void;
  error?: string;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const total = draftTotal(items);
  const difference = expected === undefined ? 0 : expected - total;

  const update = (key: number, patch: Partial<DraftItem>) =>
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  const add = (item: Partial<DraftItem>) => {
    setItems((current) => [
      ...current.filter((row) => !("name" in item) || !isBlank(row)),
      { ...blankItem(nextKey(current)), ...item },
    ]);
    // The new row is in the page after this render.
    setTimeout(() => {
      const row = listRef.current?.lastElementChild;
      row?.querySelector<HTMLInputElement>("input")?.focus();
    });
  };

  /** Enter goes to the next item instead of saving a half-typed list. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLOListElement>) => {
    const target = event.target as HTMLElement;
    if (event.key !== "Enter" || target.tagName !== "INPUT") return;
    event.preventDefault();
    if (event.nativeEvent.isComposing) return; // still typing an accent
    const next = target.closest("li")?.nextElementSibling;
    if (next) next.querySelector<HTMLInputElement>("input")?.focus();
    else if (!isBlank(items[items.length - 1])) add({});
  };

  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Các món mua</legend>
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(toSentItems(items))}
      />
      <div
        aria-hidden
        className={cn(GRID, "hidden text-xs text-muted-foreground sm:grid")}
      >
        <span>Tên món</span>
        <span className="text-right">SL</span>
        <span>Đơn vị</span>
        <span className="text-right">Đơn giá</span>
        <span className="text-right">Thành tiền</span>
      </div>
      <ol
        ref={listRef}
        onKeyDown={onKeyDown}
        className="divide-y sm:space-y-2 sm:divide-y-0"
      >
        {items.map((item, index) => {
          const n = index + 1;
          return (
            <li key={item.key} className={cn(GRID, "py-3 sm:py-0")}>
              <Input
                aria-label={`Tên món ${n}`}
                placeholder={item.discount ? "Giảm giá" : "Ví dụ: Mực"}
                className="col-span-3 sm:col-span-1"
                maxLength={200}
                value={item.name}
                onChange={(event) =>
                  update(item.key, { name: event.target.value })
                }
              />
              <Input
                aria-label={`Số lượng món ${n}`}
                aria-invalid={parseQuantity(item.quantity) === null}
                inputMode="decimal"
                autoComplete="off"
                className="row-start-2 text-right tabular-nums sm:row-start-auto"
                value={item.quantity}
                onChange={(event) =>
                  update(item.key, { quantity: event.target.value })
                }
              />
              <Input
                aria-label={`Đơn vị món ${n}`}
                className="row-start-2 sm:row-start-auto"
                maxLength={20}
                value={item.unit}
                onChange={(event) =>
                  update(item.key, { unit: event.target.value })
                }
              />
              <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                <PriceInput
                  aria-label={
                    item.discount ? `Số tiền giảm ${n}` : `Đơn giá món ${n}`
                  }
                  placeholder="Đơn giá"
                  value={draftPrice(item)}
                  onValueChange={(unit_price) =>
                    update(item.key, { unit_price, amount: null })
                  }
                />
              </div>
              <div className="col-span-4 flex items-center justify-between gap-2 sm:col-span-1 sm:block">
                <span className="text-sm text-muted-foreground sm:hidden">
                  Thành tiền
                </span>
                <MoneyInput
                  name={`item_amount_${item.key}`}
                  aria-label={`Thành tiền món ${n}`}
                  className="max-sm:w-36"
                  value={draftAmount(item)}
                  onValueChange={(amount) =>
                    update(item.key, { amount, unit_price: null })
                  }
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="col-start-4 row-start-1 sm:col-start-auto sm:row-start-auto"
                aria-label={`Xóa món ${n}`}
                onClick={() =>
                  setItems((current) =>
                    current.length === 1
                      ? [blankItem(nextKey(current))]
                      : current.filter((row) => row.key !== item.key),
                  )
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => add({})}
        >
          <Plus aria-hidden />
          Thêm món
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => add({ name: "Giảm giá", discount: true })}
        >
          <Percent aria-hidden />
          Giảm giá
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="space-y-2 rounded-md bg-muted/40 p-3 text-sm">
        <p className="flex justify-between text-base font-semibold tabular-nums">
          <span>Tổng tiền</span>
          <span>{formatVND(total)}</span>
        </p>
        {difference !== 0 ? (
          <div role="status" className="space-y-2">
            <p className="text-destructive">
              Tổng các món {difference > 0 ? "thiếu" : "dư"}{" "}
              {formatVND(Math.abs(difference))} so với số tiền đã ghi (
              {formatVND(expected!)}). Sửa lại giá các món, hoặc chọn:
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  add({
                    name: difference > 0 ? "Khoản khác" : "Giảm giá",
                    unit_price: Math.abs(difference),
                    discount: difference < 0,
                  })
                }
              >
                Thêm dòng chênh lệch
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onAcceptTotal}
              >
                Lấy theo tổng các món
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </fieldset>
  );
}

/** Read-only price list of an expense. */
export function ExpenseItemsTable({ items }: { items: ExpenseItem[] }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Giá các món</caption>
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 pr-3 text-left font-medium">
            Tên món
          </th>
          <th scope="col" className="py-1 pr-3 text-right font-medium">
            Số lượng
          </th>
          <th scope="col" className="py-1 pr-3 text-right font-medium">
            Đơn giá
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Thành tiền
          </th>
        </tr>
      </thead>
      <tbody className="divide-y border-y">
        {items.map((item, index) => (
          <tr key={index}>
            <td className="py-1.5 pr-3 whitespace-normal">{item.name}</td>
            <td className="py-1.5 pr-3 text-right whitespace-nowrap tabular-nums">
              {formatQuantity(item)}
            </td>
            <td className="py-1.5 pr-3 text-right whitespace-nowrap tabular-nums">
              {formatUnitPrice(item.unit_price)}
            </td>
            <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
              {formatVND(itemAmount(item))}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="font-medium">
          <th scope="row" colSpan={3} className="py-1.5 text-left font-medium">
            Tổng cộng
          </th>
          <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
            {formatVND(itemsTotal(items))}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
